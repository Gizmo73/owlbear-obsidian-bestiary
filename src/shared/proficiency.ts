// Saves and skills as a list of what a creature is proficient in: `saves: [dex, con]` and
// `skillprof: [perception, stealth x2]`, with the bonus worked out from its CR and stats. "x2" is
// expertise, "dex+1" is a point on top, and "all+1" in saves is one for every save, proficient or not.
// A number (`- dex: 9`) is used as it is.

import { abilityModifier, isBlank, proficiency } from "./creature";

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
