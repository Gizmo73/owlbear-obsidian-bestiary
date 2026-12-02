// Theatre of the mind: a combat made of a list of statblocks and PCs instead of tokens on a map.
// It reuses the turn logic in turns.ts by presenting its list as if it were tokens.

import { matchKey } from "./names";
import {
  EMPTY_COMBAT,
  acting,
  nextNumbers,
  pcId,
  tokenEntryId,
  type CombatState,
  type Entry,
  type MonsterToken,
  type PcToken,
} from "./turns";

export interface Combatant {
  id: string;
  creature: string;
  /** Number among this creature's combatants ("Goblin 2"). */
  n: number;
  /** What players see in their list (the GM can change it). */
  display: string;
  hp: number;
  maxHp: number;
  ac?: number;
  /** Initiative modifier. */
  mod: number;
}

export interface TheatreState {
  active: boolean;
  /** Counts every combatant ever added, for ids and the default "Creature 3" names. */
  seq: number;
  combatants: Combatant[];
  pcs: string[];
  combat: CombatState;
}

export const EMPTY_THEATRE: TheatreState = { active: false, seq: 0, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT } };

/** Stored state with anything missing filled in. */
export function readTheatre(raw: unknown): TheatreState {
  const t = (raw && typeof raw === "object" ? raw : {}) as Partial<TheatreState>;
  return {
    active: t.active === true,
    seq: typeof t.seq === "number" ? t.seq : 0,
    combatants: Array.isArray(t.combatants) ? t.combatants : [],
    pcs: Array.isArray(t.pcs) ? t.pcs : [],
    combat: { ...EMPTY_COMBAT, ...(t.combat ?? {}) },
  };
}

export interface NewCreature {
  name: string;
  hp: number;
  maxHp: number;
  ac?: number | null;
  init: number;
}

/** Add `count` of a creature, numbered after those already in the list. */
export function addCombatants(t: TheatreState, creature: NewCreature, count: number): TheatreState {
  const used = t.combatants.filter((c) => c.creature === creature.name).map((c) => c.n);
  const numbers = nextNumbers(used, count);
  const added: Combatant[] = numbers.map((n, i) => {
    const seq = t.seq + i + 1;
    const c: Combatant = { id: `c${seq}`, creature: creature.name, n, display: `Creature ${seq}`, hp: creature.hp, maxHp: creature.maxHp, mod: creature.init };
    if (creature.ac !== undefined && creature.ac !== null) c.ac = creature.ac;
    return c;
  });
  return { ...t, seq: t.seq + count, combatants: [...t.combatants, ...added] };
}

/** Add PCs by name, skipping any already in the list. */
export function addPcs(t: TheatreState, names: string[]): TheatreState {
  const have = new Set(t.pcs.map(matchKey));
  const fresh = names.filter((n) => {
    const key = matchKey(n);
    if (!key || have.has(key)) return false;
    have.add(key);
    return true;
  });
  return fresh.length ? { ...t, pcs: [...t.pcs, ...fresh] } : t;
}

/**
 * Take an entry out of the fight. If it was their turn, the turn moves back to whoever acted
 * before them, so Next carries on with the one after (and the round doesn't jump).
 */
export function removeEntry(t: TheatreState, entryId: string, entries: Entry[]): TheatreState {
  const combat = { ...t.combat };
  if (combat.turn === entryId) {
    const order = acting(entries);
    const at = order.findIndex((e) => e.id === entryId);
    combat.turn = at > 0 ? order[at - 1].id : null;
  }
  const without = (rec?: Record<string, number>) => Object.fromEntries(Object.entries(rec ?? {}).filter(([id]) => id !== entryId));
  combat.init = without(combat.init);
  combat.tiebreak = without(combat.tiebreak);
  combat.held = combat.held.filter((id) => id !== entryId);
  return {
    ...t,
    combatants: t.combatants.filter((c) => tokenEntryId(c.id) !== entryId),
    pcs: t.pcs.filter((n) => pcId(n) !== entryId),
    combat,
  };
}

export function updateCombatant(t: TheatreState, entryId: string, change: Partial<Pick<Combatant, "display" | "hp" | "maxHp">>): TheatreState {
  return { ...t, combatants: t.combatants.map((c) => (tokenEntryId(c.id) === entryId ? { ...c, ...change } : c)) };
}

/** Empty the list and the fight; the party choice stays. */
export function clearTheatre(t: TheatreState): TheatreState {
  return { ...t, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT, party: t.combat.party, members: t.combat.members } };
}

/** The list presented the way tokens would be, for buildEntries. */
export function theatreTokens(t: TheatreState): { monsters: MonsterToken[]; pcs: PcToken[] } {
  return {
    monsters: t.combatants.map((c) => ({ id: c.id, creature: c.creature, n: c.n, mod: c.mod, hp: c.hp, maxHp: c.maxHp, visible: true, shown: c.display })),
    pcs: t.pcs.map((pc) => ({ id: `theatre:${matchKey(pc)}`, pc, visible: true })),
  };
}
