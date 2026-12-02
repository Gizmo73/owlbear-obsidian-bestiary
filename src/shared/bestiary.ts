// The compact bestiary index the plugin sends to Owlbear: just what's needed
// to search, assign HP/AC and roll initiative. The full statblock stays in
// Obsidian and is shown in Fantasy Statblocks' Creature pane.

export interface BestiaryEntry {
  name: string;
  hp: number | null;
  ac: number | null;
  /** Initiative modifier (Dex modifier unless the statblock sets one). */
  init: number;
  cr: string;
  /** Squares across (Large 2, Huge 3, Gargantuan 4; everything smaller is 1). Absent from older plugins. */
  size?: number;
  /** HP if every hit die rolls its maximum. Absent when the statblock has no hit dice. */
  maxHp?: number | null;
}

const SIZE_SQUARES: Record<string, number> = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };

/** "Large", "Large beast", "Huge or smaller" -> squares across; anything unrecognised is 1. */
export function sizeSquares(size: unknown): number {
  const word = typeof size === "string" ? /[a-z]+/i.exec(size)?.[0].toLowerCase() : undefined;
  return (word && SIZE_SQUARES[word]) || 1;
}

/**
 * Maximum HP: every hit die at its highest, plus the Constitution modifier once per die
 * (13d8 with CON +2 -> 104 + 26). Without a CON score, a modifier written in the hit dice
 * ("13d8 + 26") is used, and failing that the one implied by the average HP.
 * Null when there are no usable hit dice.
 */
export function maxHpFrom(hitDice: unknown, hp: number | null, con: number | null = null): number | null {
  if (typeof hitDice !== "string") return null;
  const m = /(\d+)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?/i.exec(hitDice);
  if (!m) return null;
  const [dice, sides] = [Number(m[1]), Number(m[2])];
  const explicit = m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : null;
  const modifier =
    con !== null ? Math.floor((con - 10) / 2) * dice : (explicit ?? (hp === null ? 0 : hp - Math.floor((dice * (sides + 1)) / 2)));
  return Math.max(1, dice * sides + modifier);
}

const CR_FRACTIONS: Record<string, string> = { "0.125": "1/8", "0.25": "1/4", "0.5": "1/2" };

function leadingInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value !== "string") return null;
  const m = /-?\d+/.exec(value.replace(/[​-‎﻿]/g, ""));
  return m ? Number(m[0]) : null;
}

function signedInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value !== "string") return null;
  const m = /^\s*([+-]?\d+)/.exec(value);
  return m ? Number(m[1]) : null;
}

/** Turn a Fantasy Statblocks creature (extends already resolved) into an index entry. */
export function toEntry(creature: Record<string, unknown>): BestiaryEntry | null {
  const name = typeof creature.name === "string" ? creature.name.trim() : "";
  if (!name || creature.player === true) return null;

  const stats = Array.isArray(creature.stats) ? creature.stats : [];
  const dex = leadingInt(stats[1]);
  const init = signedInt(creature.initiative) ?? (dex === null ? 0 : Math.floor((dex - 10) / 2));

  const rawCr = creature.cr === undefined || creature.cr === null ? "" : String(creature.cr).trim();
  const cr = CR_FRACTIONS[rawCr] ?? rawCr;

  return {
    name,
    hp: leadingInt(creature.hp),
    ac: leadingInt(creature.ac),
    init,
    cr,
    size: sizeSquares(creature.size),
    maxHp: maxHpFrom(creature.hit_dice, leadingInt(creature.hp), leadingInt(stats[2])),
  };
}

/** Stable short fingerprint of an index, so clients can tell when to refetch. */
export function indexVersion(entries: BestiaryEntry[]): string {
  let h = 2166136261;
  const text = JSON.stringify(entries);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${entries.length}-${(h >>> 0).toString(36)}`;
}
