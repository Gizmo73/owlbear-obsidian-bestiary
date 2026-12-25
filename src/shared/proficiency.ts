// Saves and skills as a list of what a creature is proficient in: `saves: [dex, con]` and
// `skillprof: [perception, stealth x2]`, with the bonus worked out from its CR and stats. "x2" is
// expertise, "dex+1" is a point on top, and "all+1" in saves is one for every save, proficient or not.
// A number (`- dex: 9`) is used as it is.

import { abilityModifier, isBlank, proficiency, signed } from "./creature";
import { mapStatblocks } from "./linebreaks";

type Fields = Record<string, unknown>;

export const ABILITIES = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"];
/** By the ability they go with. */
const BY_ABILITY: Record<string, string[]> = {
  strength: ["athletics"],
  dexterity: ["acrobatics", "sleight of hand", "stealth"],
  intelligence: ["arcana", "history", "investigation", "nature", "religion"],
  wisdom: ["animal handling", "insight", "medicine", "perception", "survival"],
  charisma: ["deception", "intimidation", "performance", "persuasion"],
};
export const SKILLS = Object.values(BY_ABILITY).flat().sort();

const letters = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");
/** Its usual name, and the ability it goes with; null if it's neither a save nor a skill. */
function known(name: string): { name: string; ability: number } | null {
  const plain = letters(name);
  const save = ABILITIES.findIndex((a) => plain === a || plain === a.slice(0, 3));
  if (save >= 0) return { name: ABILITIES[save], ability: save };
  for (const [ability, skills] of Object.entries(BY_ABILITY)) {
    const skill = skills.find((s) => letters(s) === plain);
    if (skill) return { name: skill, ability: ABILITIES.indexOf(ability) };
  }
  return null;
}

/** The bonus, or null if the creature's CR or that score is missing. */
function bonus(creature: Fields, ability: number, times: number): number | null {
  const score = Array.isArray(creature.stats) ? creature.stats[ability] : null;
  if (isBlank(score) || !Number.isFinite(Number(score)) || (times && isBlank(creature.cr))) return null;
  return abilityModifier(score) + (times && times * proficiency(creature.cr));
}

/** A list, a comma separated text, or an object with a number for each. */
export function proficiencies(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flat(2);
  if (typeof value === "string") return value.split(",").map((v) => v.trim()).filter(Boolean);
  return value && typeof value === "object" ? Object.entries(value).map(([key, v]) => ({ [key]: v })) : [];
}

/** The name, how many times its proficiency bonus counts, and what's added: "stealth x2 + 1". */
function readEntry(entry: string) {
  const [, name, expert, extra] = /^(.*?)(\s*[x×*]\s*2)?(\s*[+-]\s*\d+)?$/i.exec(entry.trim())!;
  return { name, times: expert ? 2 : 1, extra: Number((extra ?? "0").replace(/\s/g, "")) };
}

/** The same with a number for each: [{ dexterity: 5 }]. "?" is what can't be worked out. */
export function withBonuses(value: unknown, creature: Fields, saves = true): Fields[] {
  const entries = proficiencies(value).map((entry) => (typeof entry === "string" ? readEntry(entry) : entry));
  type Read = ReturnType<typeof readEntry>;
  const isRead = (entry: unknown): entry is Read => !!entry && typeof entry === "object" && "times" in entry && "extra" in entry;
  const isAll = (entry: unknown) => saves && isRead(entry) && letters(entry.name) === "all";
  const all = entries.filter(isAll).reduce<number>((n, entry) => n + (entry as Read).extra, 0);
  const worked = (ability: number, times: number, extra: number) => {
    const n = bonus(creature, ability, times);
    return n === null ? "?" : n + extra + all;
  };
  const shown = entries.flatMap((entry): Fields[] => {
    if (isAll(entry)) return [];
    if (!isRead(entry)) return entry && typeof entry === "object" ? [entry as Fields] : [];
    if (!entry.name) return [];
    const is = known(entry.name);
    return [{ [is?.name ?? entry.name]: is ? worked(is.ability, entry.times, entry.extra) : "?" }];
  });
  if (!all) return shown;
  const listed = new Set(shown.flatMap(Object.keys).map((name) => known(name)?.name));
  return [...shown, ...ABILITIES.flatMap((name, i) => (listed.has(name) ? [] : [{ [name]: worked(i, 0, 0) }]))];
}

// ------------------------------------------------------------ skillsaves is now skillprof

/** For creatures written before that, also as `skillsaves+`. */
export function renameSkills<T extends object>(creature: T): T {
  const old = Object.keys(creature).filter((key) => /^skillsaves[-+~]?$/.test(key));
  if (!old.length) return creature;
  const renamed = { ...creature } as Fields;
  for (const key of old) {
    const now = key.replace("skillsaves", "skillprof");
    if (isBlank(renamed[now])) renamed[now] = renamed[key];
    delete renamed[key];
  }
  return renamed as T;
}

// ------------------------------------------------------------ converting

export interface ConvertedList {
  source: string;
  changed: boolean;
  /** Numbers that aren't what CR and stats give: "dexterity +6, not +5 (dex+1)". */
  kept: string[];
}

const scalar = (value: unknown) => (typeof value === "number" || /^[+-]?\d+$/.test(String(value)) ? String(value) : JSON.stringify(value));

/**
 * Turn the numbers in a statblock's `saves` or `skillsaves` into proficiencies where they are what the
 * creature's CR and stats give, and call the second `skillprof`. Everything else keeps its number.
 * `creature` has what it inherits. null if it can't be done without changing something else.
 */
export function convertList(source: string, field: "saves" | "skillsaves", creature: Fields, parse: (source: string) => unknown): ConvertedList | null {
  const same = { source, changed: false, kept: [] };
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const names = field === "saves" ? ["saves", "saves+"] : ["skillsaves", "skillsaves+", "skillprof", "skillprof+"];
  let before: Fields;
  try {
    before = parse(source) as Fields;
  } catch {
    return names.some((n) => lines.some((l) => l.startsWith(`${n}:`))) ? null : same;
  }
  const kept: string[] = [];
  const expected: Fields = { ...before };
  for (const name of names) {
    if (!before || !Object.hasOwn(before, name)) continue;
    const start = lines.findIndex((l) => l.startsWith(`${name}:`));
    if (start < 0) return null;
    let end = start + 1;
    while (end < lines.length && /^(\s|-\s|#|$)/.test(lines[end])) end++;
    while (end > start + 1 && !lines[end - 1].trim()) end--;
    const now = name.replace("skillsaves", "skillprof");
    if (now !== name && Object.hasOwn(before, now)) return null; // it has both
    const own = lines.slice(start, end);
    const comments = own.slice(1).filter((l) => /^\s*#/.test(l));
    const entries = proficiencies(before[name]).flatMap((e) => (e && typeof e === "object" ? Object.entries(e).map(([k, v]) => ({ [k]: v })) : [e]));

    let numbers = 0;
    const written = entries.map((entry) => {
      if (typeof entry === "string") return entry;
      if (!entry || typeof entry !== "object") return null;
      const [key, value] = Object.entries(entry)[0];
      const is = known(key);
      const n = isBlank(value) ? NaN : Number(value);
      const expect = is && bonus(creature, is.ability, 1);
      if (is && expect !== null && Number.isFinite(n)) {
        const short = field === "saves" ? is.name.slice(0, 3) : is.name;
        if (n === expect) return short;
        if (field === "skillsaves" && n === bonus(creature, is.ability, 2)) return `${short} x2`;
        kept.push(`${is.name} ${signed(n)}, not ${signed(expect!)} (${short}${signed(n - expect!)})`);
      }
      numbers++;
      return isBlank(value) ? `${key}:` : `${key}: ${scalar(value)}`;
    });
    const shorter = entries.some((entry, i) => typeof entry === "object" && typeof written[i] === "string" && !written[i]!.includes(":"));
    // A remark behind a value would be lost: then only the name changes.
    const remarks = own.some((l) => /\S.*\s#/.test(l));
    if (!shorter || remarks || written.includes(null)) {
      lines[start] = lines[start].replace(name, now);
      expected[now] = before[name];
    } else {
      const text = numbers ? [`${now}:`, ...written.map((w) => `  - ${w}`)] : [`${now}: [${written.join(", ")}]`];
      lines.splice(start, end - start, ...text, ...comments);
      expected[now] = null; // checked below
    }
    if (now !== name) delete expected[name];
  }
  const text = lines.join(eol);
  if (text === source) return { ...same, kept };
  try {
    const after = parse(text) as Fields;
    // Nothing else changed, and every bonus is still what it was.
    for (const name of names) {
      const now = name.replace("skillsaves", "skillprof");
      if (!Object.hasOwn(before, name)) continue;
      const bonuses = (value: unknown) => JSON.stringify(withBonuses(value, creature).flatMap(Object.entries).map(([k, v]) => [known(k)?.name ?? k, isBlank(v) ? null : String(v).replace("+", "")]));
      if (bonuses(after[now]) !== bonuses(before[name])) return null;
      delete expected[now];
      delete after[now];
    }
    if (JSON.stringify(after) !== JSON.stringify(expected)) return null;
  } catch {
    return null;
  }
  return { source: text, changed: true, kept };
}

/** `convertList` for each statblock in a note. `find` gives a creature with what it inherits. */
export function convertLists(note: string, field: "saves" | "skillsaves", find: (own: Fields) => Fields, parse: (source: string) => unknown) {
  let count = 0;
  let left = 0;
  const kept: string[] = [];
  const text = mapStatblocks(note, (source) => {
    let own: Fields = {};
    try {
      own = (parse(source) as Fields) ?? {};
    } catch {
      // Told by convertList.
    }
    const result = convertList(source, field, find(own), parse);
    if (!result) left++;
    if (result?.changed) count++;
    kept.push(...(result?.kept ?? []));
    return result?.source ?? source;
  });
  return { text, count, left, kept };
}
