import { EXERCISES, MOODS, SENSATIONS, AMOUNTS, ZONES } from "../public/lists.js";

export type Body = Record<string, unknown>;

export const isBody = (x: unknown): x is Body => typeof x === "object" && x !== null && !Array.isArray(x);
export const isInt = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
export const isCode = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{22}$/.test(x);
export const isDate = (x: unknown): x is string => {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(x);
};
const oneOf = (list: readonly string[], x: unknown): x is string => typeof x === "string" && list.includes(x);

export interface Entry { zone: string; what: string; amount: string }
export interface Feeling { mood: string; entries: Entry[]; note: string }

export function isFeeling(x: Body): x is Body & Feeling {
  return oneOf(MOODS, x.mood) && typeof x.note === "string" && x.note.length <= 500 &&
    Array.isArray(x.entries) && x.entries.length <= ZONES.length * SENSATIONS.length &&
    x.entries.every((e) => isBody(e) && Object.keys(e).length === 3 &&
      oneOf(ZONES, e.zone) && oneOf(SENSATIONS, e.what) && oneOf(AMOUNTS, e.amount));
}

export const isLevels = (x: unknown): x is Record<string, number> =>
  isBody(x) && Object.entries(x).every(([k, n]) => oneOf(EXERCISES, k) && isInt(n, 0, 9));
export const isExercises = (x: unknown): x is string[] =>
  Array.isArray(x) && x.length <= EXERCISES.length && x.every((k) => oneOf(EXERCISES, k));

export function isKey(x: unknown, bytes: number, decode: (t: string) => Uint8Array): x is string {
  if (typeof x !== "string" || x.length > 200) return false;
  try { return decode(x).length === bytes; } catch { return false; }
}
