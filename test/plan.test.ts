import { describe, expect, it } from "vitest";
import { learn, plan, repetitions } from "../public/plan.js";
import { GUIDE } from "../public/exercises.js";
import { EXERCISES, ZONES } from "../public/lists.js";

const feeling = (mood: string, ...zones: string[]) => ({ mood, note: "", entries: zones.map((zone) => ({ zone, what: "Dolore", amount: "Poco" })) });

describe("guided session", () => {
  it("starts with five seated exercises", () => expect(plan(undefined, {}, []).list).toEqual(["marcia", "collo", "petto", "torsione", "caviglie"]));
  it("offers nothing when unwell or with chest discomfort", () => {
    expect(plan(feeling("Male"), {}, []).list).toEqual([]);
    expect(plan(feeling("Così così", "Petto"), {}, []).list).toEqual([]);
  });
  it("skips exercises that use a sore area", () => {
    const p = plan(feeling("Così così", "Ginocchia"), {}, []);
    expect(p.list).toEqual(["collo", "petto", "torsione"]);
    expect(p.skipped.map((s) => s.exercise)).toEqual(["marcia", "caviglie"]);
  });
  it("adds standing exercises after three easy ones", () => {
    expect(plan(undefined, { marcia: 1, collo: 1 }, []).list).not.toContain("fianco");
    expect(plan(undefined, { marcia: 1, collo: 1, petto: 1 }, []).list).toContain("polpacci");
  });
  it("adds repetitions up to the limit and sets sore exercises aside", () => {
    let known: { levels: Record<string, number>; excluded: string[] } = { levels: {}, excluded: [] };
    for (let i = 0; i < 12; i++) known = learn("Facile", "collo", known.levels, known.excluded);
    expect(repetitions("collo", known.levels)).toBe(GUIDE.collo.max);
    known = learn("Fastidio", "petto", known.levels, known.excluded);
    expect(plan(undefined, known.levels, known.excluded).aside).toEqual(["petto"]);
  });
  it("uses only names the server accepts", () => {
    expect(Object.keys(GUIDE).sort()).toEqual([...EXERCISES].sort());
    for (const x of Object.values(GUIDE)) for (const z of x.zones) expect(ZONES).toContain(z);
  });
});
