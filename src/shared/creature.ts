// What a statblock's fields hold: whether there's anything in them yet, and the numbers derived from them.

type Fields = Record<string, unknown>;

/** Nothing filled in: empty text, or a list or object with only empty things in it. */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.every(isBlank);
  if (typeof value === "object") return Object.values(value).every(isBlank);
  return false;
}

/** The name the creature template starts with. */
const PLACEHOLDER = "new monster";
export const hasRealName = (c: Fields | null | undefined) =>
  !isBlank(c?.name) && String(c!.name).trim().toLowerCase() !== PLACEHOLDER;

/** Fields a template fills in by itself; they don't make it a creature yet. */
const TEMPLATE_FIELDS = new Set([
  "name", "bestiary", "layout", "statblock", "source", "size", "type", "subtype", "alignment", "cr", "cr_role", "speed", "stats",
  "languages", "dice", "render", "columns", "forceColumns", "columnWidth", "columnHeight",
]);

/** A new statblock with nothing in it worth drawing yet. */
export function isUnfinished(c: Fields | null | undefined): boolean {
  if (!c) return true;
  return !hasRealName(c) && Object.entries(c).every(([key, value]) => TEMPLATE_FIELDS.has(key) || isBlank(value));
}

export function crNumber(cr: unknown): number {
  const [top, bottom] = String(cr ?? "").split("/").map(parseFloat);
  const n = bottom ? top / bottom : top;
  return Number.isFinite(n) ? n : 0;
}
export const proficiency = (cr: unknown) => Math.max(2, 2 + Math.floor((Math.ceil(crNumber(cr)) - 1) / 4));
export const abilityModifier = (score: unknown) => Math.floor((Number(score) - 10) / 2);
export const signed = (n: number) => (n < 0 ? `-${-n}` : `+${n}`);
