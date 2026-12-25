// How hard an encounter is, by adding up challenge ratings: each character brings a budget for its level,
// no creature should be above a cap, several minions count as one creature, and a solo creature on its own
// goes by how far it is below the cap. The numbers come from the user's own book, kept in the settings.

import type { CreatureSpec } from "./encounter";
import { crNumber, isBlank } from "./creature";

export const DIFFICULTIES = ["Trivial", "Easy", "Standard", "Hard", "Extreme"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface Budgets {
  /** Per character, by average level. */
  levels: Map<number, { easy: number; standard: number; hard: number; cap: number }>;
  /** From this CR on, how many minions count as one creature; lowest CR first. */
  minions: { cr: number; count: number }[];
  /** For up to this many characters, how far below the cap a solo creature still is this hard. */
  solo: { players: number; hard: number; standard: number; easy: number }[];
}

export const BUDGET_HELP = `# level  easy  standard  hard  CR cap
# minions  from CR  how many count as one
# solo  up to players  hard  standard  easy (how far below the cap)`;

/** One line for each row, as in BUDGET_HELP. Says which line is wrong; null if there are no rows. */
export function parseBudgets(text: string): Budgets | string | null {
  const budgets: Budgets = { levels: new Map(), minions: [], solo: [] };
  for (const [i, line] of text.split("\n").entries()) {
    const words = line.replace(/#.*/, "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const kind = /^[a-z]+$/i.test(words[0]) ? words.shift()!.toLowerCase() : "level";
    const numbers = words.map((w) => (/^\d+(\.\d+)?(\/\d+)?$/.test(w) ? crNumber(w) : NaN));
    const size = { level: 5, minions: 2, solo: 4 }[kind];
    if (numbers.length !== size || numbers.some(Number.isNaN)) return `Line ${i + 1} isn't right: "${line.trim()}"`;
    const [a, b, c, d, e] = numbers;
    if (kind === "minions") budgets.minions.push({ cr: a, count: Math.max(1, b) });
    else if (kind === "solo") budgets.solo.push({ players: a, hard: b, standard: c, easy: d });
    else budgets.levels.set(a, { easy: b, standard: c, hard: d, cap: e });
  }
  budgets.minions.sort((a, b) => a.cr - b.cr);
  budgets.solo.sort((a, b) => a.players - b.players);
  return budgets.levels.size ? budgets : null;
}

export interface Rating {
  difficulty: Difficulty;
  /** Something is above the CR cap: too much for them, whatever it adds up to. */
  overCap: boolean;
  /** What the creatures add up to. */
  spent: number;
  /** For the whole party; null for a solo creature, which has no budget. */
  budget: { easy: number; standard: number; hard: number } | null;
  /** "9 left to Hard" */
  hint: string;
  warnings: string[];
  /** Left out: not in the bestiary, or no CR. */
  unknown: string[];
}

/** 17.5, 0.13 */
export const crText = (n: number) => String(Math.round(n * 100) / 100);
const hasRole = (creature: Record<string, unknown>, role: string) => new RegExp(`\\b${role}s?\\b`, "i").test(String(creature.cr_role ?? ""));

/** The ones there's advice about. */
const ROLES = ["solo", "leader", "support", "controller"];

/** What one creature takes of the budget: its CR, or its part of a group of minions (of `from`'s CR). */
export const cost = (cr: number, minion: boolean, budgets: Budgets, from = cr) =>
  cr / (minion ? (budgets.minions.filter((m) => m.cr <= from).at(-1)?.count ?? 1) : 1);

/** `find` gives a creature from the bestiary. null if the budgets have no row for this level. */
export function rate(
  creatures: CreatureSpec[],
  party: { players: number; level: number },
  budgets: Budgets,
  find: (name: string) => Record<string, unknown> | null,
): Rating | null {
  const row = budgets.levels.get(party.level);
  if (!row || !party.players) return null;
  const unknown: string[] = [];
  const foes: { name: string; count: number; cr: number; minion: boolean; role: string }[] = [];
  for (const { name, count, ally } of creatures) {
    if (ally) continue;
    const creature = find(name);
    if (!creature || isBlank(creature.cr) || !/^\s*\d/.test(String(creature.cr))) unknown.push(name);
    else foes.push({ name, count, cr: crNumber(creature.cr), minion: hasRole(creature, "minion"), role: ROLES.find((role) => hasRole(creature, role)) ?? "" });
  }

  const warnings = foes.filter((f) => f.cr > row.cap).map((f) => `${f.name} is CR ${crText(f.cr)}, above the cap of ${crText(row.cap)} for level ${party.level}`);
  const total = foes.reduce((sum, f) => sum + cost(f.cr, f.minion, budgets) * f.count, 0);
  const spent = Math.round(total * 1e6) / 1e6; // ten tenths are one

  const overCap = foes.some((f) => f.cr > row.cap);
  const countOf = (...roles: string[]) => foes.filter((f) => !f.minion && roles.includes(f.role)).reduce((n, f) => n + f.count, 0);

  // A solo creature by how far it is below the cap.
  const solos = foes.filter((f) => f.role === "solo" && !f.minion);
  const band = budgets.solo.find((b) => party.players <= b.players) ?? budgets.solo.at(-1);
  const below = row.cap - Math.max(...solos.map((f) => f.cr));
  const asSolo: Difficulty | null =
    !solos.length || !band ? null
    : below < 0 ? "Extreme"
    : below <= band.hard ? "Hard"
    : below <= band.standard ? "Standard"
    : below <= band.easy ? "Easy"
    : "Trivial";
  if (asSolo && foes.length === 1 && solos[0].count === 1) {
    const hint = below > band!.hard ? `Hard is a solo of CR ${band!.hard ? `${crText(row.cap - band!.hard)} to ` : ""}${crText(row.cap)}` : "";
    return { difficulty: asSolo, overCap, spent, budget: null, hint, warnings, unknown };
  }

  const budget = { easy: row.easy * party.players, standard: row.standard * party.players, hard: row.hard * party.players };
  // Between two budgets it's whichever is nearer.
  let difficulty: Difficulty =
    spent < budget.easy ? "Trivial"
    : spent > budget.hard ? "Extreme"
    : spent >= (budget.standard + budget.hard) / 2 ? "Hard"
    : spent >= (budget.easy + budget.standard) / 2 ? "Standard"
    : "Easy";
  // Company doesn't make a solo creature easier than it is alone.
  if (asSolo && DIFFICULTIES.indexOf(asSolo) > DIFFICULTIES.indexOf(difficulty)) difficulty = asSolo;
  const left = budget.hard - spent;
  const hint = left > 0 ? `${crText(left)} ${difficulty === "Hard" ? "CR left" : "left to Hard"}` : left < 0 ? `${crText(-left)} over Hard` : "";

  if (solos.length) warnings.push(`${solos[0].name} is a Solo, meant to be fought on its own`);
  if (countOf("leader", "support") > 1) warnings.push("More than one leader or support: what they do for the others adds up");
  if (countOf("controller") > 2) warnings.push("More than two controllers");
  const minions = foes.filter((f) => f.minion).reduce((n, f) => n + f.count, 0);
  if (minions > 5 * party.players) warnings.push(`${minions} minions, more than five for each player: let them act in separate groups`);
  const standing = foes.reduce((n, f) => n + f.count, 0) - minions;
  if (standing > 3 * party.players) warnings.push(`${standing} creatures, not counting minions: more than three for each player`);
  if (standing === 1 && !minions && !solos.length && party.players > 1 && difficulty !== "Trivial" && !overCap) {
    warnings.push(`One creature against ${party.players}, and it isn't a Solo: likely easier than it looks`);
  }
  return { difficulty, overCap, spent, budget, hint, warnings, unknown };
}
