// Theatre of the mind: a combat made of a list of statblocks and PCs instead of tokens on a map.
// It reuses the turn logic in turns.ts by presenting its list as if it were tokens.

import { matchKey } from "./names";
import {
  EMPTY_COMBAT,
  acting,
  buildEntries,
  nextNumbers,
  pcId,
  publicOrder,
  tokenEntryId,
  type CombatState,
  type Entry,
  type MonsterToken,
  type PcToken,
  type PublicOrder,
} from "./turns";

export interface Combatant {
  id: string;
  creature: string;
  /** Number among this creature's unnamed combatants ("Goblin 2"). Unset when there's only one. */
  n?: number;
  /** A name the GM gave it, which players see too. Unset: its creature's name, with its number. */
  display?: string;
  hp: number;
  maxHp: number;
  ac?: number;
  /** Initiative modifier. */
  mod: number;
}

export interface TheatreState {
  active: boolean;
  /** Bumped on every save, so the panel can tell its own stale echoes from newer changes. */
  rev: number;
  /** Counts every combatant ever added, for ids. */
  seq: number;
  combatants: Combatant[];
  pcs: string[];
  combat: CombatState;
}

export const EMPTY_THEATRE: TheatreState = { active: false, rev: 0, seq: 0, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT } };

/** Stored state with anything missing filled in. */
export function readTheatre(raw: unknown): TheatreState {
  const t = (raw && typeof raw === "object" ? raw : {}) as Partial<TheatreState>;
  return renumber({
    active: t.active === true,
    rev: typeof t.rev === "number" ? t.rev : 0,
    seq: typeof t.seq === "number" ? t.seq : 0,
    combatants: Array.isArray(t.combatants) ? t.combatants.map(withoutOldDefault) : [],
    pcs: Array.isArray(t.pcs) ? t.pcs : [],
    combat: { ...EMPTY_COMBAT, ...(t.combat ?? {}) },
  });
}

/** Up to 0.17.0-beta.1 every combatant had a number, and players saw "Creature 3" until it was renamed. */
function withoutOldDefault(c: Combatant): Combatant {
  if (c.display === undefined || c.n === undefined) return c;
  const { display, n, ...rest } = c;
  return /^Creature \d+$/.test(display) ? { ...rest, n } : { ...rest, display };
}

/** What a combatant is called, in the GM's list and the players'. */
export const shownName = (c: Combatant): string => c.display ?? (c.n ? `${c.creature} ${c.n}` : c.creature);

/**
 * Number the creatures without a name of their own: "Goblin" alone, "Goblin 1" and "Goblin 2" together.
 * Until the fight starts they're counted afresh each time, so naming or removing one closes the gap. Once
 * players can see them, everyone keeps their number and only newcomers get one.
 */
function renumber(t: TheatreState): TheatreState {
  const started = t.combat.round > 0;
  const given = new Set(t.combatants.flatMap((c) => (c.display === undefined ? [] : [c.display.toLowerCase()])));
  const numbers = new Map<string, number | undefined>();
  for (const creature of new Set(t.combatants.map((c) => c.creature))) {
    const unnamed = t.combatants.filter((c) => c.creature === creature && c.display === undefined);
    const kept = started ? unnamed.filter((c) => c.n) : [];
    for (const c of kept) numbers.set(c.id, c.n);
    const fresh = unnamed.filter((c) => !kept.includes(c));
    if (unnamed.length === 1 && !given.has(creature.toLowerCase())) continue;
    // A name such as "Goblin 3" typed by the GM keeps that number for itself.
    const used = kept.map((c) => c.n!);
    for (const name of given) {
      const n = name.startsWith(`${creature.toLowerCase()} `) ? Number(name.slice(creature.length + 1)) : NaN;
      if (Number.isInteger(n)) used.push(n);
    }
    const next = nextNumbers(used, fresh.length);
    fresh.forEach((c, i) => numbers.set(c.id, next[i]));
  }
  return {
    ...t,
    combatants: t.combatants.map(({ n: _, ...c }) => {
      const n = numbers.get(c.id);
      return n === undefined ? c : { ...c, n };
    }),
  };
}

interface NewCreature {
  name: string;
  hp: number;
  maxHp: number;
  ac?: number | null;
  init: number;
}

/** `base` followed by the lowest number from `from` that isn't taken yet ("Creature 2"). */
function numbered(taken: Set<string>, base: string, from: number): string {
  for (let k = from; ; k++) {
    const name = `${base} ${k}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/** Add `count` of a creature. */
export function addCombatants(t: TheatreState, creature: NewCreature, count: number): TheatreState {
  const added: Combatant[] = Array.from({ length: count }, (_, i) => {
    const c: Combatant = { id: `c${t.seq + i + 1}`, creature: creature.name, hp: creature.hp, maxHp: creature.maxHp, mod: creature.init };
    if (creature.ac !== undefined && creature.ac !== null) c.ac = creature.ac;
    return c;
  });
  return renumber({ ...t, seq: t.seq + count, combatants: [...t.combatants, ...added] });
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
  combat.pending = (combat.pending ?? []).filter((id) => id !== entryId);
  combat.downed = (combat.downed ?? []).filter((id) => id !== entryId);
  combat.twice = (combat.twice ?? []).filter((id) => id !== entryId);
  return renumber({
    ...t,
    combatants: t.combatants.filter((c) => tokenEntryId(c.id) !== entryId),
    pcs: t.pcs.filter((n) => pcId(n) !== entryId),
    combat,
  });
}

/** Change a creature's HP. */
export function updateCombatant(t: TheatreState, entryId: string, change: Partial<Pick<Combatant, "hp" | "maxHp">>): TheatreState {
  return { ...t, combatants: t.combatants.map((c) => (tokenEntryId(c.id) === entryId ? { ...c, ...change } : c)) };
}

/**
 * Give a creature a name of its own, or take it away again with an empty one. A name that's already in use
 * gets a number; before the fight, another creature's "Goblin 3" can be taken over, as the others recount.
 */
export function renameCombatant(t: TheatreState, entryId: string, name: string): TheatreState {
  const wanted = name.trim();
  const others = t.combatants.filter((c) => tokenEntryId(c.id) !== entryId);
  const inUse = t.combat.round > 0 ? others : others.filter((c) => c.display !== undefined);
  const taken = new Set(inUse.map((c) => shownName(c).toLowerCase()));
  return renumber({
    ...t,
    combatants: t.combatants.map((c) => {
      if (tokenEntryId(c.id) !== entryId || wanted === shownName(c)) return c;
      const { display: _, n: __, ...rest } = c;
      return wanted ? { ...rest, display: taken.has(wanted.toLowerCase()) ? numbered(taken, wanted, 2) : wanted } : rest;
    }),
  });
}

/** Empty the list and the fight; the party choice stays. */
export function clearTheatre(t: TheatreState): TheatreState {
  return { ...t, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT, party: t.combat.party, members: t.combat.members } };
}

/**
 * The theatre's fight as the map keeps it. Monster entries move to their new tokens (`idMap`: theatre
 * entry id -> map entry id); anything whose token wasn't placed is dropped. Held monsters that aren't
 * downed wait hidden for a reveal, like an inserted encounter.
 */
export function combatForMap(c: CombatState, idMap: Map<string, string>): CombatState {
  const move = (id: string): string | null => (id.startsWith("t:") ? (idMap.get(id) ?? null) : id);
  const list = (ids?: string[]) => (ids ?? []).map(move).filter((id): id is string => id !== null);
  const rec = (r?: Record<string, number>) =>
    Object.fromEntries(Object.entries(r ?? {}).flatMap(([id, v]) => { const to = move(id); return to === null ? [] : [[to, v]]; }));
  const held = list(c.held);
  const downed = list(c.downed);
  const pending = new Set(list(c.pending));
  for (const id of held) if (id.startsWith("t:") && !downed.includes(id)) pending.add(id);
  return {
    ...c,
    turn: c.turn === null ? null : move(c.turn),
    init: rec(c.init),
    tiebreak: rec(c.tiebreak),
    held,
    downed,
    pending: [...pending],
    twice: list(c.twice),
  };
}

/** The list presented the way tokens would be, for buildEntries. */
export function theatreTokens(t: TheatreState): { monsters: MonsterToken[]; pcs: PcToken[] } {
  return {
    monsters: t.combatants.map((c) => ({ id: c.id, creature: c.creature, n: c.n, mod: c.mod, hp: c.hp, maxHp: c.maxHp, visible: true, shown: shownName(c), plate: shownName(c) })),
    pcs: t.pcs.map((pc) => ({ id: `theatre:${matchKey(pc)}`, pc, visible: true })),
  };
}

/** What players see of the list: names only, whichever tab the GM is on, and nothing until the fight starts. */
export function theatreOrder(t: TheatreState): PublicOrder & { active: boolean } {
  if (t.combat.round <= 0) return { active: t.active, round: 0, entries: [] };
  const { monsters, pcs } = theatreTokens(t);
  return { active: t.active, ...publicOrder(buildEntries(monsters, pcs, t.combat), t.combat) };
}
