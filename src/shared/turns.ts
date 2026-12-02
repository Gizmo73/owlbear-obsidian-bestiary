// Turn order, independent of Owlbear: grouping tokens into entries, sorting,
// stepping turns and deciding what players may see.
//
// - Every monster token is its own entry ("Goblin 1", "Goblin 2"), but tokens of the
//   same creature share one roll, so they act back to back.
// - PCs take part while a token on the map is linked to them; the GM types their rolls.
// - Held entries (the eye button: "not in combat yet") and skulled (downed) monsters are skipped and
//   hidden from players. Hiding a token on the map only keeps it out of the players' list.
// - Entries on the same initiative can be put in any order by hand (`tiebreak`).
// - Players only ever get names and whose turn it is: never HP.

import { matchKey } from "./names";

export interface CombatState {
  /** 0 = combat not started. */
  round: number;
  /** Entry id whose turn it is. */
  turn: string | null;
  party: string | null;
  /** PC names in the chosen party. */
  members: string[];
  /** Entry id -> initiative total. */
  init: Record<string, number>;
  /** Entry ids that haven't joined the combat yet. */
  held: string[];
  /** Hand-made order among entries on the same initiative: lower goes first. */
  tiebreak?: Record<string, number>;
  /** Held entries placed hidden on the map (an encounter); they join the fight when revealed. */
  pending?: string[];
  /** Held entries the GM marked as downed (skull): they can be brought back, with or without full HP. */
  downed?: string[];
  /** A "Lair action" row at count 20 (anywhere in the order it's given). */
  lair?: boolean;
  /** Monster entries that act twice a round, at counts 20 and 10 (solo bosses). */
  twice?: string[];
}

export const EMPTY_COMBAT: CombatState = { round: 0, turn: null, party: null, members: [], init: {}, held: [], tiebreak: {}, pending: [], downed: [], lair: false, twice: [] };

export interface PublicOrder {
  round: number;
  entries: { name: string; active: boolean }[];
}

export interface MonsterToken {
  id: string;
  creature: string;
  /** Per-creature number ("Goblin 2"). */
  n?: number;
  /** Initiative modifier. */
  mod: number;
  hp: number;
  maxHp: number;
  /** Visible to players on the map. */
  visible: boolean;
  /** The token's name plate as players see it ("Goblin 2", or "" if it has none). */
  shown?: string;
  /** The GM's own name for the token, if its name plate was changed: the GM list uses it instead of the statblock's name. */
  plate?: string;
}

export interface PcToken {
  id: string;
  pc: string;
  visible: boolean;
}

export interface EntryToken {
  id: string;
  hp?: number;
  maxHp?: number;
  visible: boolean;
}

export interface Entry {
  id: string;
  kind: "monster" | "pc" | "event";
  name: string;
  /** Monsters: shared-roll group (one per creature). PCs: same as id. */
  group: string;
  mod: number;
  init: number | null;
  held: boolean;
  /** Marked downed with the skull (also held). */
  downed: boolean;
  /** Set by a rule (acts twice), not rolled or typed. */
  fixed?: boolean;
  /** The second turn of a creature that acts twice: the entry it repeats. */
  repeat?: string;
  /** Position set by hand among entries on the same initiative. */
  tie?: number;
  /** Monsters: what players see on the token's name plate, never the bestiary name. */
  shown?: string;
  tokens: EntryToken[];
}

/** Shared-roll group for a creature (also accepted as an entry id from 0.2.0 scenes). */
export const monsterId = (creature: string) => `m:${matchKey(creature)}`;
/** The lair action row (at most one). */
export const LAIR_ID = "x:lair";
export const tokenEntryId = (tokenId: string) => `t:${tokenId}`;
export const pcId = (name: string) => `p:${matchKey(name)}`;

/** "Goblin 2" when there are several Goblins in the scene, plain "Goblin" when there's one. */
export function monsterName(creature: string, n: number | undefined, siblings: number): string {
  return siblings > 1 && n ? `${creature} ${n}` : creature;
}

/**
 * The name plate players see on a monster token: "Goblin 2" when there are several of the
 * creature, otherwise the token's own label. `base` is the label before numbering. A token
 * with no label gets just "#2": the bestiary name would give away what it really is.
 */
export function nameplate(base: string, n: number | undefined, siblings: number): string {
  return siblings > 1 && n ? (base.trim() ? `${base.trim()} ${n}` : `#${n}`) : base;
}

/** "Goblin 2" -> "Goblin": the label a number was added to. */
export function withoutNumber(label: string): string {
  return label.replace(/\s+\d+$/, "");
}

/** Smallest unused positive numbers, e.g. used [1, 3] and count 2 -> [2, 4]. */
export function nextNumbers(used: Iterable<number>, count: number): number[] {
  const taken = new Set(used);
  const out: number[] = [];
  for (let n = 1; out.length < count; n++) if (!taken.has(n)) out.push(n);
  return out;
}

export function buildEntries(monsters: MonsterToken[], pcTokens: PcToken[], state: CombatState): Entry[] {
  const byId = new Map<string, Entry>();
  const held = new Set(state.held);
  const downed = new Set(state.downed ?? []);
  const twice = new Set(state.twice ?? []);
  const initOf = (...ids: string[]) => {
    for (const id of ids) if (typeof state.init[id] === "number") return state.init[id];
    return null;
  };
  const make = (id: string, kind: Entry["kind"], name: string, mod: number, group = id): Entry => ({
    id,
    kind,
    name,
    group,
    mod,
    // Monsters fall back to their group's roll (how 0.2.0 stored it).
    init: initOf(id, group),
    held: held.has(id) || held.has(group),
    downed: downed.has(id),
    tie: typeof state.tiebreak?.[id] === "number" ? state.tiebreak[id] : undefined,
    tokens: [],
  });

  const siblings = new Map<string, number>();
  for (const t of monsters) siblings.set(monsterId(t.creature), (siblings.get(monsterId(t.creature)) ?? 0) + 1);
  for (const t of monsters) {
    const group = monsterId(t.creature);
    const id = tokenEntryId(t.id);
    const entry = make(id, "monster", t.plate?.trim() || monsterName(t.creature, t.n, siblings.get(group)!), t.mod, group);
    entry.tokens.push({ id: t.id, hp: t.hp, maxHp: t.maxHp, visible: t.visible });
    entry.shown = t.shown;
    byId.set(id, entry);
    if (twice.has(id)) {
      // A boss that acts twice: counts 20 and 10, whatever it rolled. The second turn shares its HP and name.
      entry.init = 20;
      entry.fixed = true;
      const secondId = `${id}+2`;
      byId.set(secondId, {
        ...entry,
        id: secondId,
        name: `${entry.name} (2nd turn)`,
        group: secondId,
        init: 10,
        tie: typeof state.tiebreak?.[secondId] === "number" ? state.tiebreak[secondId] : undefined,
        repeat: id,
        tokens: entry.tokens,
      });
    }
  }

  if (state.lair) {
    const id = LAIR_ID;
    const entry = make(id, "event", "Lair action", 0);
    entry.init = initOf(id) ?? 20;
    byId.set(id, entry);
  }

  // PCs take part only while they have a token on the map.
  for (const t of pcTokens) {
    const id = pcId(t.pc);
    const entry = byId.get(id) ?? make(id, "pc", t.pc, 0);
    entry.tokens.push({ id: t.id, visible: t.visible });
    byId.set(id, entry);
  }

  return [...byId.values()].sort(compareEntries);
}

/**
 * Highest initiative first; unrolled last. Ties: the GM's hand-made order if set (entries
 * placed by hand before ones that weren't), then monsters first, higher modifier, name.
 */
/** On the same count: monsters, then characters, then the lair action (which loses ties). */
const KIND_RANK = { monster: 0, pc: 1, event: 2 } as const;

export function compareEntries(a: Entry, b: Entry): number {
  if (a.init === null || b.init === null) {
    if (a.init !== b.init) return a.init === null ? 1 : -1;
  } else if (a.init !== b.init) return b.init - a.init;
  if (a.init !== null && (a.tie !== undefined || b.tie !== undefined)) {
    if (a.tie === undefined) return 1;
    if (b.tie === undefined) return -1;
    if (a.tie !== b.tie) return a.tie - b.tie;
  }
  if (a.kind !== b.kind) return KIND_RANK[a.kind] - KIND_RANK[b.kind];
  if (a.mod !== b.mod) return b.mod - a.mod;
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}

/**
 * Move an entry up (-1) or down (+1) among those on the same initiative. Returns the new
 * tiebreak map (every entry in that tie numbered in its new order), or null if it can't move.
 */
export function moveInTie(entries: Entry[], state: CombatState, id: string, dir: -1 | 1): Record<string, number> | null {
  const me = entries.find((e) => e.id === id);
  if (!me || me.init === null) return null;
  const tied = entries.filter((e) => e.init === me.init);
  const i = tied.findIndex((e) => e.id === id);
  const j = i + dir;
  if (j < 0 || j >= tied.length) return null;
  const order = tied.map((e) => e.id);
  [order[i], order[j]] = [order[j], order[i]];
  const tiebreak = { ...(state.tiebreak ?? {}) };
  order.forEach((tid, k) => (tiebreak[tid] = k));
  return tiebreak;
}

/** True when the neighbour above (-1) or below (+1) is on the same initiative. */
export function tiedWith(entries: Entry[], index: number, dir: -1 | 1): boolean {
  const me = entries[index];
  const other = entries[index + dir];
  return !!me && !!other && me.init !== null && me.init === other.init;
}

/** Entries that take turns: rolled, not held. */
export function acting(entries: Entry[]): Entry[] {
  return entries.filter((e) => e.init !== null && !e.held);
}

/**
 * Move the turn forward (+1) or back (-1). Starts combat if it hasn't started.
 * If the current entry has stopped acting (held, downed, removed), moves relative
 * to where it sat in the order.
 */
export function step(entries: Entry[], state: CombatState, dir: 1 | -1): Pick<CombatState, "turn" | "round"> {
  const order = acting(entries);
  if (!order.length) return { turn: null, round: state.round };
  if (state.round === 0 || state.turn === null) return { turn: order[0].id, round: Math.max(1, state.round) };

  let idx = order.findIndex((e) => e.id === state.turn);
  if (idx === -1) {
    // Current entry no longer acts: find its old slot among all entries.
    const all = entries.findIndex((e) => e.id === state.turn);
    const after = all === -1 ? -1 : order.findIndex((e) => entries.indexOf(e) > all);
    if (dir === 1) {
      if (after === -1) return { turn: order[0].id, round: state.round + 1 };
      return { turn: order[after].id, round: state.round };
    }
    idx = after === -1 ? order.length : after;
  }

  let next = idx + dir;
  let round = state.round;
  if (next >= order.length) {
    next = 0;
    round++;
  } else if (next < 0) {
    next = order.length - 1;
    round = Math.max(1, round - 1);
  }
  return { turn: order[next].id, round };
}

/**
 * Initiative for every monster entry that has none: one d20 per creature, shared by all
 * its tokens. A creature that already has a roll (e.g. Goblin 4 linked mid-fight) joins it.
 */
export function rollMissing(entries: Entry[], init: Record<string, number>, d20: () => number): Record<string, number> {
  const next = { ...init };
  const groupRoll = new Map<string, number>();
  const rolled = (e: Entry) => e.kind === "monster" && !e.fixed;
  for (const e of entries) if (rolled(e) && e.init !== null && !groupRoll.has(e.group)) groupRoll.set(e.group, e.init);
  for (const e of entries) {
    if (!rolled(e) || e.init !== null) continue;
    if (!groupRoll.has(e.group)) groupRoll.set(e.group, d20() + e.mod);
    next[e.id] = groupRoll.get(e.group)!;
  }
  return next;
}

/** What players see: rolled entries that are in the fight and visible on the map. No HP, and
 * monsters go by their token's name plate, never the bestiary name. */
export function publicOrder(entries: Entry[], state: CombatState): PublicOrder {
  return {
    round: state.round,
    entries: acting(entries)
      .filter((e) => e.kind !== "monster" || e.tokens.some((t) => t.visible))
      .map((e) => ({ name: e.kind === "monster" ? e.shown?.trim() || "Creature" : e.name, active: e.id === state.turn })),
  };
}

export function rollD20(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * 20);
}

/**
 * Roll again for every monster (one d20 per creature, shared by its tokens). PCs' rolls stay.
 * Returns the new init map and tiebreak map.
 */
export function rerollMonsters(
  entries: Entry[],
  state: Pick<CombatState, "init" | "tiebreak">,
  d20: () => number,
): { init: Record<string, number>; tiebreak: Record<string, number> } {
  const monsterIds = new Set(entries.filter((e) => e.kind === "monster").flatMap((e) => [e.id, e.group]));
  entries = entries.filter((e) => !e.repeat);
  const keep = (rec: Record<string, number>) => Object.fromEntries(Object.entries(rec).filter(([id]) => !monsterIds.has(id)));
  const cleared = entries.map((e) => (e.kind === "monster" && !e.fixed ? { ...e, init: null } : e));
  return { init: rollMissing(cleared, keep(state.init), d20), tiebreak: keep(state.tiebreak ?? {}) };
}

/**
 * Entries that were placed held-and-hidden join the fight once their token is visible.
 * `visible` maps entry id -> token visible on the map; an id with no token keeps its marks (Owlbear's undo can bring a deleted token back).
 * Returns the new held/pending lists, or null if nothing changed.
 */
export function releaseRevealed(
  state: Pick<CombatState, "held" | "pending" | "downed">,
  visible: Map<string, boolean>,
): { held: string[]; pending: string[]; downed: string[] } | null {
  const pending = state.pending ?? [];
  if (!pending.length) return null;
  const revealed = new Set(pending.filter((id) => visible.get(id) === true));
  const stillPending = pending.filter((id) => visible.get(id) !== true);
  if (!revealed.size && stillPending.length === pending.length) return null;
  return { held: state.held.filter((id) => !revealed.has(id)), pending: stillPending, downed: (state.downed ?? []).filter((id) => !revealed.has(id)) };
}

/**
 * Forget per-token entries (initiative, holds) of tokens that are gone from the map, e.g. deleted in
 * Owlbear. Characters (`p:`) and old per-creature keys (`m:`) are left alone. Null if nothing changed.
 */
export function pruneGone(state: CombatState, tokenIds: Set<string>): Partial<CombatState> | null {
  const gone = (id: string) => id.startsWith("t:") && !tokenIds.has(id);
  const list = (ids?: string[]) => (ids ?? []).filter((id) => !gone(id));
  const rec = (r?: Record<string, number>) => Object.fromEntries(Object.entries(r ?? {}).filter(([id]) => !gone(id)));
  const next = { init: rec(state.init), tiebreak: rec(state.tiebreak), held: list(state.held), pending: list(state.pending), downed: list(state.downed), twice: list(state.twice) };
  const changed =
    Object.keys(next.init).length !== Object.keys(state.init).length ||
    Object.keys(next.tiebreak).length !== Object.keys(state.tiebreak ?? {}).length ||
    next.held.length !== state.held.length ||
    next.pending.length !== (state.pending ?? []).length ||
    next.downed.length !== (state.downed ?? []).length ||
    next.twice.length !== (state.twice ?? []).length;
  return changed ? next : null;
}
