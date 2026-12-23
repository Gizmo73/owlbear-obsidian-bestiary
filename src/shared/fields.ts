// The text put in a statblock when a field is picked from the suggestions.

import { abilityModifier, crNumber, isBlank, proficiency, signed } from "./creature";

const traits = (field: string) => `${field}:\n  - name: {cursor}\n    desc: ""`;
const levels = ["1st level (4 slots)", "2nd level (3 slots)", "3rd level (3 slots)", "4th level (3 slots)", "5th level (3 slots)", "6th level (1 slot)", "7th level (1 slot)", "8th level (1 slot)", "9th level (1 slot)"];

/** By field; {cursor} is where typing continues, the rest is listed in PLACEHOLDERS. */
export const FIELD_DEFAULTS: Record<string, string> = {
  bestiary: "bestiary: true",
  stats: "stats: [{cursor}10, 10, 10, 10, 10, 10]",
  saves: "saves:\n  - {cursor}dexterity: ",
  skillsaves: "skillsaves:\n  - {cursor}perception: ",
  traits: traits("traits"),
  actions: traits("actions"),
  bonus_actions: traits("bonus_actions"),
  reactions: traits("reactions"),
  legendary_actions: traits("legendary_actions"),
  villain_actions: `villain_actions:\n${[1, 2, 3].map((n) => `  - name: ${n === 1 ? "{cursor}" : ""}(Round ${n})\n    desc: ""`).join("\n")}`,
  tactics: 'tactics: "{cursor}"',
  spells: [
    "spells:",
    '  - "The {name} is a {level}-level spellcaster. Its spellcasting ability is {ability} (spell save DC {dc}, {attack} to hit with spell attacks). It has the following spells prepared:"',
    '  - Cantrips (at will): "{cursor}"',
    ...levels.map((l) => `  - ${l}: ""`),
  ].join("\n"),
};

export const PLACEHOLDERS: Record<string, string> = {
  cursor: "where typing continues",
  name: "the creature's name",
  level: "hit dice, or CR if there are none (5th)",
  ability: "its best mental ability",
  dc: "spell save DC",
  attack: "spell attack bonus (+5)",
};

/** The text for a field: the user's own, ours, or one that fits how the layout shows it. */
export function fieldDefault(field: string, own: Record<string, string> = {}, type?: string): string {
  if (own[field]) return own[field];
  if (Object.hasOwn(FIELD_DEFAULTS, field)) return FIELD_DEFAULTS[field];
  if (type === "traits") return traits(field);
  if (type === "saves" || type === "spells") return `${field}:\n  - `;
  if (type === "table") return `${field}: [{cursor}]`;
  return `${field}: `;
}

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** Fill in a default for this creature. `line` and `ch` say where {cursor} was (the end if it had none). */
export function fillDefault(text: string, creature: Record<string, unknown>): { text: string; line: number; ch: number } {
  const stats = Array.isArray(creature.stats) ? creature.stats.map(Number) : [];
  const [best] = (["Intelligence", "Wisdom", "Charisma"] as const)
    .map((ability, i) => ({ ability, mod: Number.isFinite(stats[i + 3]) ? abilityModifier(stats[i + 3]) : 0 }))
    .sort((a, b) => b.mod - a.mod);
  const bonus = proficiency(creature.cr) + best.mod;
  const dice = /(\d+)\s*d\s*\d+/i.exec(String(creature.hit_dice ?? ""));
  const values: Record<string, string> = {
    name: isBlank(creature.name) ? "creature" : String(creature.name).replace(/["\\]/g, ""),
    level: ordinal(dice ? Number(dice[1]) : Math.max(1, Math.ceil(crNumber(creature.cr)))),
    ability: best.ability,
    dc: String(8 + bonus),
    attack: signed(bonus),
  };
  const filled = text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
  const at = filled.indexOf("{cursor}");
  const before = (at < 0 ? filled : filled.slice(0, at)).split("\n");
  return { text: filled.replaceAll("{cursor}", ""), line: before.length - 1, ch: before.at(-1)!.length };
}

/** Fields a layout's scripts read: `monster.cr_role`, `monster["hit_dice"]`. */
export function fieldsInCode(code: string): string[] {
  return [...code.matchAll(/\bmonster\??\.\s*(\w+)(?!\w|\s*\()|\bmonster\s*(?:\?\.)?\[\s*["'`](\w+)["'`]\s*\]/g)].map((m) => m[1] ?? m[2]);
}
