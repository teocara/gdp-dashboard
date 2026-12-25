import { GUIDE, SEATED, STANDING } from "./exercises.js";

export const repetitions = (k, levels) => Math.min(GUIDE[k].max, GUIDE[k].start + (levels[k] ?? 0));
export const standingUnlocked = (levels) => Object.values(levels).filter((n) => n > 0).length > 2;

/** Today's guided session, from how the person feels and what earlier sessions taught us. */
export function plan(feeling, levels, excluded) {
  const sore = feeling?.entries.map((e) => e.zone) ?? [];
  const soreZone = (k) => GUIDE[k].zones.find((z) => sore.includes(z));
  const all = [...SEATED, ...(standingUnlocked(levels) ? STANDING : [])];
  const active = all.filter((k) => !excluded.includes(k));
  const rest = feeling?.mood === "Male" || sore.includes("Petto");
  return {
    list: rest ? [] : active.filter((k) => !soreZone(k)),
    skipped: active.filter(soreZone).map((k) => ({ exercise: k, zone: soreZone(k) })),
    aside: all.filter((k) => excluded.includes(k)),
  };
}

export const minutes = (list, levels) => Math.max(1, Math.round(
  list.reduce((s, k) => s + repetitions(k, levels) * GUIDE[k].sides * (GUIDE[k].hold + 2) + 25, 0) / 60));

/** What the next session should remember after one answer. */
export function learn(answer, k, levels, excluded) {
  if (answer === "Facile") return { levels: { ...levels, [k]: Math.min(9, (levels[k] ?? 0) + 1) }, excluded };
  if (answer === "Fastidio") return { levels, excluded: [...new Set([...excluded, k])] };
  return { levels, excluded };
}
