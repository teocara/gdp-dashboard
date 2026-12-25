import { applyD1Migrations, createScheduledController } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { sha256 } from "../src/index";
import { addDays, localNow } from "../src/dates";

declare global { namespace Cloudflare { interface Env { TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] } } }

const CODE = "abcdefghijklmnopqrstuv", ORIGIN = "https://app.test";
const SUB = {
  endpoint: "https://web.push.apple.com/anna",
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg",
};
const call = (method: string, path: string, cookie = "", body?: unknown) => {
  const text = JSON.stringify(body ?? {});
  return exports.default.fetch(ORIGIN + path, {
    method, headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json", "content-length": String(text.length) }) },
    ...(method === "GET" ? {} : { body: text }),
  });
};
const invite = async (id: string, code: string) => env.DB.batch([
  env.DB.prepare("INSERT INTO users (id, name) VALUES (?, ?)").bind(id, id),
  env.DB.prepare("INSERT INTO invites (code_hash, user_id) VALUES (?, ?)").bind(await sha256(code), id),
]);
const enter = async (code: string) => (await call("POST", "/api/activate", "", { code })).headers.get("set-cookie")!.split(";")[0]!;
const read = async (cookie: string) => (await call("GET", "/api/state", cookie)).json<any>();
const today = () => localNow(new Date(), "Europe/Rome").date;

let anna = "";
beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const t of ["days", "feelings", "push_subs", "reminders", "invites", "sessions", "users"]) await env.DB.exec(`DELETE FROM ${t}`);
  await invite("Anna", CODE);
  anna = await enter(CODE);
});
afterEach(() => vi.restoreAllMocks());

describe("access", () => {
  it("uses a link once and refuses strangers", async () => {
    expect((await call("POST", "/api/activate", "", { code: CODE })).status).toBe(410);
    expect((await call("GET", "/api/state")).status).toBe(401);
    expect((await call("GET", "/api/state", "__Host-sessione=x")).status).toBe(401);
  });
  it("keeps two people's data apart", async () => {
    await invite("Bruno", "B".repeat(22));
    const bruno = await enter("B".repeat(22));
    await call("PUT", "/api/day", anna, { date: today(), done: true, minutes: 10 });
    expect((await read(bruno)).days).toEqual({});
    expect((await read(anna)).days).toEqual({ [today()]: 10 });
  });
  it("signs out the old phone when a new link is used", async () => {
    await env.DB.prepare("INSERT INTO invites (code_hash, user_id) VALUES (?, 'Anna')").bind(await sha256("N".repeat(22))).run();
    await enter("N".repeat(22));
    expect((await call("GET", "/api/state", anna)).status).toBe(401);
  });
  it("refuses posts that another site could send", async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/day`, { method: "PUT", headers: { cookie: anna, "content-type": "text/plain" }, body: "{}" });
    expect(res.status).toBe(415);
  });
  it("puts the code in the installed app's address, and nothing unsafe", async () => {
    const page = await (await call("GET", `/?c=${CODE}`)).text();
    expect(page).toContain(`/manifest.webmanifest?c=${CODE}`);
    expect((await (await call("GET", `/manifest.webmanifest?c=${CODE}`)).json<any>()).start_url).toBe(`/?c=${CODE}`);
    expect((await (await call("GET", "/manifest.webmanifest?c=%22x")).json<any>()).start_url).toBe("/");
  });
});

describe("records", () => {
  it("logs, undoes and limits days to the last week", async () => {
    const put = async (date: string, done = true) => (await call("PUT", "/api/day", anna, { date, done, minutes: null })).status;
    expect(await put(addDays(today(), -7))).toBe(200);
    expect(await put(addDays(today(), -8))).toBe(400);
    expect(await put(addDays(today(), 1))).toBe(400);
    expect(await put("2026-02-31")).toBe(400);
    expect(await put(addDays(today(), -7), false)).toBe(200);
    expect((await read(anna)).days).toEqual({});
  });
  it("saves how the person feels and rejects unknown answers", async () => {
    const feeling = { date: today(), mood: "Così così", entries: [{ zone: "Ginocchia", what: "Bruciore", amount: "Poco" }], note: "da ieri" };
    expect((await call("PUT", "/api/feeling", anna, feeling)).status).toBe(200);
    const { date, ...saved } = feeling;
    expect((await read(anna)).feelings[date]).toEqual(saved);
    expect((await call("PUT", "/api/feeling", anna, { ...feeling, entries: [{ zone: "<b>", what: "Dolore", amount: "Poco" }] })).status).toBe(400);
    expect((await call("PUT", "/api/feeling", anna, { ...feeling, date: addDays(today(), -1) })).status).toBe(409);
  });
  it("saves choices and exercise levels", async () => {
    await call("PUT", "/api/settings", anna, { goal: 3, hour: 9 });
    await call("PUT", "/api/guide", anna, { levels: { collo: 1 }, excluded: ["torsione"] });
    expect(await read(anna)).toMatchObject({ goal: 3, hour: 9, levels: { collo: 1 }, excluded: ["torsione"] });
    expect((await call("PUT", "/api/settings", anna, { goal: 8, hour: 9 })).status).toBe(400);
  });
  it("postpones only when a phone can receive the reminder", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-05T09:05:00Z"), toFake: ["Date"] });
    try {
      expect((await call("POST", "/api/snooze", anna)).status).toBe(412);
      await call("PUT", "/api/push", anna, SUB);
      expect(await (await call("POST", "/api/snooze", anna)).json()).toEqual({ snooze: 725 });
      expect((await call("POST", "/api/snooze", anna)).status).toBe(409);
    } finally { vi.useRealTimers(); }
  });
  it("deletes everything on request", async () => {
    await call("PUT", "/api/day", anna, { date: today(), done: true, minutes: null });
    expect((await call("DELETE", "/api/me", anna, {})).status).toBe(400);
    expect((await call("DELETE", "/api/me", anna, { confirm: true })).status).toBe(200);
    for (const t of ["days", "sessions", "invites", "users"]) {
      expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())?.n).toBe(0);
    }
  });
});

describe("sending reminders", () => {
  const run = async (at: string) => {

    await worker.scheduled!(createScheduledController({ scheduledTime: new Date(at), cron: "*/15 * * * *" }), env);

  };
  const push = (status: number) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status }));
  beforeEach(async () => { expect((await call("PUT", "/api/push", anna, SUB)).status).toBe(200); });

  it("sends one a day at 10 in Rome", async () => {
    const sent = push(201);
    await run("2027-01-05T08:45:00Z"); expect(sent).toHaveBeenCalledTimes(0);
    await run("2027-01-05T09:00:00Z"); expect(sent).toHaveBeenCalledTimes(1);
    await run("2027-01-05T09:15:00Z"); expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0]![0]).toBe(SUB.endpoint);
  });
  it("skips days already done", async () => {
    const sent = push(201);
    await env.DB.prepare("INSERT INTO days (user_id, date) VALUES ('Anna', '2027-01-05')").run();
    await run("2027-01-05T09:00:00Z"); expect(sent).toHaveBeenCalledTimes(0);
  });
  it("tries again after a temporary failure", async () => {
    const sent = push(503);
    await run("2027-01-05T09:00:00Z"); await run("2027-01-05T09:15:00Z"); expect(sent).toHaveBeenCalledTimes(2);
  });
  it("forgets a phone that no longer accepts notifications", async () => {
    push(410);
    await run("2027-01-05T09:00:00Z");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM push_subs").first<{ n: number }>())?.n).toBe(0);
  });
  it("slows down after five unanswered days, then resumes", async () => {
    const sent = push(201);
    for (let i = 4; i <= 10; i++) await run(`2027-01-${String(i).padStart(2, "0")}T09:00:00Z`); // Mon–Sun
    expect(sent).toHaveBeenCalledTimes(5);
    await run("2027-01-11T09:00:00Z"); expect(sent).toHaveBeenCalledTimes(6);
    await run("2027-01-12T09:00:00Z"); expect(sent).toHaveBeenCalledTimes(6);
    await env.DB.prepare("INSERT INTO days (user_id, date) VALUES ('Anna', '2027-01-12')").run();
    await run("2027-01-13T09:00:00Z"); expect(sent).toHaveBeenCalledTimes(7);
  });
  it("refuses endpoints that are not push services", async () => {
    expect((await call("PUT", "/api/push", anna, { ...SUB, endpoint: "https://example.com/x" })).status).toBe(400);
  });
});
