import { describe, expect, it } from "vitest";
import { addDays, localNow, monday } from "../src/dates";
import { b64url, encrypt, isPushEndpoint, unb64url, vapidHeader } from "../src/push";
import { reminderDue, snoozeMinute, type ReminderFacts } from "../src/reminders";

const base: ReminderFacts = {
  date: "2026-12-29", minute: 600, hour: 10, goal: 4, doneToday: false, doneThisWeek: 0, mood: null,
  unanswered: 0, sent: false, snoozeMin: null, snoozeSent: false,
}; // A Tuesday at 10:00.
const due = (x: Partial<ReminderFacts>) => reminderDue({ ...base, ...x });

describe("reminder rules", () => {
  it("sends once, at the chosen time", () => {
    expect(due({ minute: 599 })).toBe(null);
    expect(due({})).toBe("first");
    expect(due({ sent: true })).toBe(null);
    expect(due({ minute: 720 })).toBe(null);
  });
  it("stays quiet when done, unwell or at the weekly goal", () => {
    expect(due({ doneToday: true })).toBe(null);
    expect(due({ mood: "Male" })).toBe(null);
    expect(due({ mood: "Così così" })).toBe("first");
    expect(due({ doneThisWeek: 3 })).toBe("first");
    expect(due({ doneThisWeek: 4 })).toBe(null);
  });
  it("slows to Monday and Thursday after five unanswered reminders", () => {
    expect(due({ unanswered: 4 })).toBe("first");
    expect(due({ unanswered: 5 })).toBe(null);
    expect(due({ unanswered: 5, date: "2026-12-28" })).toBe("first");
    expect(due({ unanswered: 5, date: "2026-12-31" })).toBe("first");
  });
  it("replaces the usual time with one snooze", () => {
    expect(due({ snoozeMin: 720 })).toBe(null);
    expect(due({ snoozeMin: 720, minute: 720, sent: true })).toBe("snooze");
    expect(due({ snoozeMin: 720, minute: 735, snoozeSent: true })).toBe(null);
    expect(due({ snoozeMin: 720, minute: 720, doneToday: true })).toBe(null);
  });
  it("snoozes two hours after now or the usual time, never past 22", () => {
    expect(snoozeMinute(480, 10)).toBe(720);
    expect(snoozeMinute(615, 10)).toBe(735);
    expect(snoozeMinute(1201, 10)).toBe(null);
  });
});

describe("dates", () => {
  it("uses the person's day, also across midnight and summer time", () => {
    expect(localNow(new Date("2026-12-25T23:30:00Z"), "Europe/Rome")).toEqual({ date: "2026-12-26", minute: 30 });
    expect(localNow(new Date("2026-07-01T08:00:00Z"), "Europe/Rome")).toEqual({ date: "2026-07-01", minute: 600 });
  });
  it("starts weeks on Monday, across a year end", () => {
    expect(monday("2027-01-03")).toBe("2026-12-28");
    expect(monday("2026-12-28")).toBe("2026-12-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("push", () => {
  it("matches the worked example in RFC 8291", async () => {
    const pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", raw = unb64url(pub);
    const jwk = { kty: "EC", crv: "P-256", x: b64url(raw.slice(1, 33)), y: b64url(raw.slice(33)) };
    const alg = { name: "ECDH", namedCurve: "P-256" };
    const pair = {
      publicKey: await crypto.subtle.importKey("jwk", jwk, alg, true, []),
      privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, alg, false, ["deriveBits"]),
    };
    const out = await encrypt("When I grow up, I want to be a watermelon", {
      p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    }, unb64url("DGv6ra1nlYgDCS1FRnbzlw"), pair);
    expect(b64url(out)).toBe("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  });
  it("signs a VAPID token the push service can verify", async () => {
    const VAPID_PUBLIC_KEY = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    const h = await vapidHeader("https://web.push.apple.com/abc", { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", VAPID_SUBJECT: "https://example.com" }, 0);
    const [head = "", claims = "", sig = ""] = h.slice("vapid t=".length).split(",")[0]!.split(".");
    expect(JSON.parse(new TextDecoder().decode(unb64url(claims)))).toEqual({ aud: "https://web.push.apple.com", exp: 43200, sub: "https://example.com" });
    const key = await crypto.subtle.importKey("raw", unb64url(VAPID_PUBLIC_KEY), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64url(sig), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
  });
  it("accepts only real push services", () => {
    expect(isPushEndpoint("https://web.push.apple.com/x")).toBe(true);
    for (const bad of ["http://web.push.apple.com/x", "https://push.apple.com.evil.com/x", "https://evilpush.apple.com.x/", "https://localhost/x", "nope"]) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });
});
