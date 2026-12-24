// The rows of the bestiary view in Bases: read from statblocks, then filtered and sorted.

import { crNumber, hasRealName, isBlank } from "./creature";
import { environments } from "./environment";

export interface Row {
  path: string;
  name: string;
  cr: string;
  /** null if it has no CR: sorts last and is in no CR range. */
  crValue: number | null;
  role: string;
  type: string;
  size: string;
  ac: string;
  hp: string;
  environment: string[];
}

export const COLUMNS = {
  name: "Name",
  cr: "CR",
  role: "Role",
  type: "Type",
  size: "Size",
  ac: "AC",
  hp: "HP",
  environment: "Environment",
} as const;
export type Column = keyof typeof COLUMNS;

/** What the user picked; empty means all. CRs are as numbers: "0.5". In a list, any of them will do. */
export interface Filters {
  search: string;
  crMin: string;
  crMax: string;
  type: string[];
  size: string[];
  role: string[];
  environment: string[];
}
export const NO_FILTERS: Filters = { search: "", crMin: "", crMax: "", type: [], size: [], role: [], environment: [] };
export const LISTS = ["type", "size", "role", "environment"] as const;
export type ListFilter = (typeof LISTS)[number];

const text = (value: unknown) => (isBlank(value) || typeof value === "object" ? "" : String(value).trim());

/** A list, a comma separated text or one value; links are shown by their name. */
function list(value: unknown): string[] {
  return environments(value).map((v) =>
    v
      .replace(/<(STATBLOCK-WIKI-LINK)>(.+?)<\1>/g, "[[$2]]") // as the bestiary has them
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
      .trim(),
  );
}

/** `frontmatter` only supplies the environment, for statblocks that don't have one. */
export function toRow(creature: Record<string, unknown>, path: string, frontmatter?: Record<string, unknown> | null): Row | null {
  if (!hasRealName(creature)) return null;
  const cr = text(creature.cr);
  const own = list(creature.environment);
  return {
    path,
    name: text(creature.name),
    cr,
    crValue: /^\s*\d/.test(cr) ? crNumber(cr) : null,
    role: text(creature.cr_role),
    type: text(creature.type),
    size: text(creature.size),
    ac: text(creature.ac),
    hp: text(creature.hp),
    environment: own.length ? own : list(frontmatter?.environment),
  };
}

/** "Humanoid (elf, wizard)" is a humanoid. */
const baseType = (type: string) => type.replace(/[(,].*$/s, "").trim();
export const isPicked = (picked: string[], value: string) => picked.some((p) => p.toLowerCase() === value.toLowerCase());
const passes = (picked: string[], ...values: string[]) => !picked.length || values.some((v) => isPicked(picked, v));

export function filterRows(rows: Row[], f: Filters): Row[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const limits = [f.crMin, f.crMax].map((v) => (v === "" ? null : Number(v)));
  // Picked the wrong way round: still that range.
  const [min, max] = limits[0] !== null && limits[1] !== null && limits[0] > limits[1] ? [limits[1], limits[0]] : limits;
  return rows.filter(
    (r) =>
      words.every((w) => r.name.toLowerCase().includes(w)) &&
      (min === null || (r.crValue !== null && r.crValue >= min)) &&
      (max === null || (r.crValue !== null && r.crValue <= max)) &&
      passes(f.type, baseType(r.type)) &&
      passes(f.size, r.size) &&
      passes(f.role, r.role) &&
      passes(f.environment, ...r.environment),
  );
}

const SIZES = ["tiny", "small", "medium", "large", "huge", "gargantuan"];
const byText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** What a column sorts by; null is empty and always goes last. */
function sortValue(row: Row, column: Column): string | number | null {
  if (column === "cr") return row.crValue;
  if (column === "ac" || column === "hp") {
    const n = parseFloat(row[column]);
    return Number.isNaN(n) ? null : n;
  }
  if (column === "size") {
    const i = SIZES.indexOf(row.size.toLowerCase());
    return i < 0 ? null : i;
  }
  return (column === "environment" ? row.environment.join(", ") : row[column]) || null;
}

export function sortRows(rows: Row[], column: Column, descending: boolean): Row[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [sortValue(a, column), sortValue(b, column)];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || byText(a.name, b.name);
    const order = typeof x === "number" && typeof y === "number" ? x - y : byText(String(x), String(y));
    return (descending ? -order : order) || byText(a.name, b.name);
  });
}

/** What the filters offer: only what's in these creatures, whatever the capitals. */
export function filterChoices(rows: Row[]) {
  const unique = (values: string[]) => {
    const found = new Map<string, string>();
    for (const v of values) if (v && !found.has(v.toLowerCase())) found.set(v.toLowerCase(), v);
    return [...found.values()].sort(byText);
  };
  const crs = new Map<number, string>();
  for (const r of rows) if (r.crValue !== null && !crs.has(r.crValue)) crs.set(r.crValue, r.cr.split(/[\s(]/)[0]);
  const place = (size: string) => (SIZES.indexOf(size.toLowerCase()) + 1 || 99);
  return {
    cr: [...crs].sort(([a], [b]) => a - b).map(([value, label]) => ({ value: String(value), label })),
    type: unique(rows.map((r) => baseType(r.type))),
    size: unique(rows.map((r) => r.size)).sort((a, b) => place(a) - place(b)),
    role: unique(rows.map((r) => r.role)),
    environment: unique(rows.flatMap((r) => r.environment)),
  };
}
