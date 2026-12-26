// Who is in the party, and at what level: from each character's own note, unless a level is typed in.

import { matchKey } from "./names";

export const MAX_LEVEL = 20;

/** A whole number from 1 to 20, or nothing. */
export function toLevel(value: unknown): number | undefined {
  const n = Math.trunc(Number(value));
  return n >= 1 && n <= MAX_LEVEL ? n : undefined;
}

/** "Rogue 4/Paladin 5" is 9: a note's `class` property, also as a list. Undefined without a level in it. */
export function classLevel(value: unknown): number | undefined {
  const text = [value].flat().filter((v) => typeof v === "string").join("/");
  // A number straight after a word, so not "5e" or "(2014)".
  const levels = [...text.matchAll(/(?<=\p{L}\)?\s*)\b\d{1,2}\b/gu)].map((m) => Number(m[0]));
  return toLevel(levels.reduce((sum, n) => sum + n, 0));
}

/** Tagged `Character`, as a list or text, with or without "#", or with one below it ("Character/Old"). */
export const isCharacter = (tags: unknown) =>
  [tags].flat().some((t) => typeof t === "string" && t.split(/[\s,]+/).some((tag) => /^#?character(\/|$)/i.test(tag)));

/** A character's note: one tagged as such. */
export interface CharacterNote {
  path: string;
  name: string;
  aliases: string[];
  className: string;
  /** Undefined if its class doesn't say. */
  level?: number;
}

/**
 * The note for a character: the one chosen for them, else the only one with that name or alias, else the
 * only one whose name starts with theirs ("Berald" for "Berald Barclay"). Of several, the only one with a
 * level. "several": it takes a choice.
 */
export function noteFor(player: { name: string; note?: string }, notes: CharacterNote[]): CharacterNote | "several" | undefined {
  const chosen = player.note && notes.find((n) => n.path === player.note);
  if (chosen) return chosen;
  const key = matchKey(player.name);
  if (!key) return undefined;
  const words = player.name.trim().toLowerCase();
  const ways: ((n: CharacterNote) => boolean)[] = [
    (n) => matchKey(n.name) === key,
    (n) => n.aliases.some((a) => matchKey(a) === key),
    (n) => n.name.toLowerCase().startsWith(`${words} `),
  ];
  for (const way of ways) {
    const found = notes.filter(way);
    const levelled = found.filter((n) => n.level !== undefined);
    if (found.length) return found.length === 1 ? found[0] : levelled.length === 1 ? levelled[0] : "several";
  }
  return undefined;
}

/** Who of the party isn't there: by name, or only how many are. */
export interface Attendance {
  present?: number;
  absent?: string[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const isAbsent = (name: string, who: Attendance) => !!who.absent?.some((a) => same(a, name));

/** With one member there or not. (Names of others stay: the block may be for another party.) */
export function attend(who: Attendance, name: string, here: boolean): Attendance {
  const absent = (who.absent ?? []).filter((a) => !same(a, name));
  if (!here) absent.push(name);
  return absent.length ? { absent } : {};
}

export interface Crew {
  players: number;
  /** The average, rounded down; undefined while someone's level isn't known. */
  level?: number;
  lowest?: number;
  highest?: number;
  /** Those there without a level of their own: they have the party's. */
  without: string[];
}

export function crew(party: { members: string[]; level?: number }, who: Attendance, levelOf: (name: string) => number | undefined): Crew {
  const here = party.members.filter((m) => !isAbsent(m, who));
  const own = here.map(levelOf);
  const without = here.filter((_, i) => own[i] === undefined);
  const players = who.absent?.length ? here.length : (who.present ?? here.length);
  const levels = own.map((l) => l ?? party.level);
  if (!levels.length) return { players, level: party.level, without };
  if (levels.some((l) => l === undefined)) return { players, without };
  const known = levels as number[];
  return { players, level: Math.floor(known.reduce((a, b) => a + b, 0) / known.length), lowest: Math.min(...known), highest: Math.max(...known), without };
}
