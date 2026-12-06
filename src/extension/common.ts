// Shared bits for the extension's pages (background, context-menu embed, popover).

import { isImage, type Item } from "@owlbear-rodeo/sdk";
import type { BestiaryEntry } from "../shared/bestiary";
import { DEFAULT_PORT, type EncountersPayload, type PartiesPayload, type TokenArt } from "../shared/protocol";
import type { StagedEncounter } from "../shared/encounter";
import { matchKey } from "../shared/names";
import { EMPTY_COMBAT, type CombatState, type MonsterToken, type PcToken, type PublicOrder, withoutNumber } from "../shared/turns";

export const EXT_ID = "com.gizmo73.obsidian-bestiary";
/** Token metadata: the linked creature and its HP. */
export const TOKEN_KEY = `${EXT_ID}/creature`;
/** Local (GM-only) label items carry this metadata. */
export const LABEL_KEY = `${EXT_ID}/hp-label`;
export const MENU_ID = `${EXT_ID}/menu`;
/** Token metadata: the token is this PC (initiative only, no HP). */
export const PC_KEY = `${EXT_ID}/pc`;
/** Scene metadata: turn-order state, written by the GM's panel. */
export const COMBAT_KEY = `${EXT_ID}/combat`;
/** Scene metadata: the order players see (names only), written by the GM's background page. */
export const ORDER_KEY = `${EXT_ID}/order`;
/** Room metadata: the theatre-of-the-mind combat (a list instead of tokens). */
export const THEATRE_KEY = `${EXT_ID}/theatre`;
/** Room metadata: what players see of the theatre combat (names only), and whether it's on. */
export const THEATRE_ORDER_KEY = `${EXT_ID}/theatre-order`;
/** Local (GM-only) ring around whoever's turn it is. */
export const RING_KEY = `${EXT_ID}/turn-ring`;

/** Absolute URL of a file next to the current page (the SDK resolves relative paths against the site root). */
export const asset = (file: string) => new URL(file, location.href).href;

export interface TokenCreature {
  name: string;
  hp: number;
  maxHp: number;
  ac?: number | null;
  init: number;
  /** Per-creature number in the scene ("Goblin 2"). */
  n?: number;
  /** The token's own label before a number was added (restored when unlinked). */
  label?: string;
  /** The label last written by the extension, to notice when the GM renames the token. */
  shown?: string;
  /** Changed from another creature: a stand-in whose picture mustn't be saved for this creature. */
  reskin?: boolean;
}

/**
 * Owlbear's own code crashes on `undefined` or `null` inside metadata ("Cannot convert
 * undefined or null to object") and then never answers, so strip them from everything we write.
 */
export function clean<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clean) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined && v !== null) out[k] = clean(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Safety valve for automatic writes: allow a token to be rewritten at most `max` times per
 * `windowMs`. If something (an Owlbear quirk, another extension) keeps undoing our change,
 * we stop instead of fighting it in a loop.
 */
export function makeWriteGuard(max = 3, windowMs = 5000) {
  const writes = new Map<string, number[]>();
  return (id: string): boolean => {
    const now = Date.now();
    const recent = (writes.get(id) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      writes.set(id, recent);
      return false;
    }
    recent.push(now);
    writes.set(id, recent);
    return true;
  };
}

export function readCreature(metadata: Record<string, unknown>): TokenCreature | null {
  const c = metadata[TOKEN_KEY] as TokenCreature | undefined;
  return c && typeof c.name === "string" ? c : null;
}

/** Replace an image token's visible label (its name plate). */
export function setLabel(text: { plainText: string; richText: unknown[] }, value: string) {
  text.plainText = value;
  text.richText = [{ type: "paragraph", children: [{ text: value }] }];
}

export function readPc(metadata: Record<string, unknown>): string | null {
  const pc = metadata[PC_KEY] as { name?: string } | undefined;
  return pc && typeof pc.name === "string" ? pc.name : null;
}

export function readCombat(metadata: Record<string, unknown>): CombatState {
  const c = metadata[COMBAT_KEY] as Partial<CombatState> | undefined;
  return { ...EMPTY_COMBAT, ...(c ?? {}) };
}

export function readOrder(metadata: Record<string, unknown>): PublicOrder | null {
  return (metadata[ORDER_KEY] as PublicOrder | undefined) ?? null;
}

/** Escape text for innerHTML. */
export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The text on an image token's name plate ("" if it has none or isn't an image). */
export const labelOf = (item: Item): string => (isImage(item) ? (item.text?.plainText ?? "") : "");

/** Linked monster tokens and PC tokens in the scene, in the shape the turn logic wants. */
/**
 * The GM's own name for a token, read from its name plate, or undefined to go by the statblock.
 * A bare "#2", or a plate that's just the creature's name ("Goblin 2"), isn't a rename.
 */
export function plateName(plate: string, creature: string): string | undefined {
  const p = plate.trim();
  const base = withoutNumber(p).trim();
  if (!base || /^#\d*$/.test(base) || matchKey(base) === matchKey(creature)) return undefined;
  return p;
}

export function combatTokens(items: Item[]): { monsters: MonsterToken[]; pcs: PcToken[] } {
  const monsters: MonsterToken[] = [];
  const pcs: PcToken[] = [];
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (c) {
      monsters.push({ id: item.id, creature: c.name, n: c.n, mod: c.init, hp: c.hp, maxHp: c.maxHp, visible: item.visible, shown: labelOf(item), plate: plateName(labelOf(item), c.name) });
      continue;
    }
    const pc = readPc(item.metadata);
    if (pc) pcs.push({ id: item.id, pc, visible: item.visible });
  }
  return { monsters, pcs };
}

/** Numbers already used by tokens of `creature` (skipping `except`). */
export function usedNumbers(items: Item[], creature: string, except: Set<string> = new Set()): number[] {
  const out: number[] = [];
  for (const item of items) {
    if (except.has(item.id)) continue;
    const c = readCreature(item.metadata);
    if (c && c.name === creature && c.n) out.push(c.n);
  }
  return out;
}

export function creatureFromEntry(entry: BestiaryEntry): TokenCreature {
  // "Max HP" starts creatures on their highest possible HP (when the statblock has hit dice).
  const max = (getUseMaxHp() ? entry.maxHp : null) ?? entry.hp ?? 1;
  return clean({ name: entry.name, hp: max, maxHp: max, ac: entry.ac, init: entry.init });
}

// ------------------------------------------------------------ local storage (per browser, per extension origin)

export interface CachedIndex {
  version: string;
  vault: string;
  savedAt: number;
  creatures: BestiaryEntry[];
}

const INDEX_KEY = "obsidian-bestiary:index";
const PORT_KEY = "obsidian-bestiary:port";
const PARTIES_KEY = "obsidian-bestiary:parties";
const ENCOUNTERS_KEY = "obsidian-bestiary:encounters";
const LAST_PARTY_KEY = "obsidian-bestiary:last-party";

export function loadEncounters(): EncountersPayload | null {
  try {
    const raw = localStorage.getItem(ENCOUNTERS_KEY);
    return raw ? (JSON.parse(raw) as EncountersPayload) : null;
  } catch {
    return null;
  }
}

export function saveEncounters(payload: EncountersPayload) {
  try {
    localStorage.setItem(ENCOUNTERS_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function loadParties(): PartiesPayload | null {
  try {
    const raw = localStorage.getItem(PARTIES_KEY);
    return raw ? (JSON.parse(raw) as PartiesPayload) : null;
  } catch {
    return null;
  }
}

export function saveParties(parties: PartiesPayload) {
  try {
    localStorage.setItem(PARTIES_KEY, JSON.stringify(parties));
  } catch {
    /* ignore */
  }
}

export function getLastParty(): string | null {
  try {
    return localStorage.getItem(LAST_PARTY_KEY);
  } catch {
    return null;
  }
}

export function setLastParty(name: string | null) {
  try {
    if (name) localStorage.setItem(LAST_PARTY_KEY, name);
    else localStorage.removeItem(LAST_PARTY_KEY);
  } catch {
    /* ignore */
  }
}

export function loadIndex(): CachedIndex | null {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    return raw ? (JSON.parse(raw) as CachedIndex) : null;
  } catch {
    return null;
  }
}

export function saveIndex(index: CachedIndex) {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    /* storage unavailable: the background keeps it in memory */
  }
}

const UNTICKED_KEY = "obsidian-bestiary:unticked-members";

/** Party members the GM has unticked (not at the table tonight), per party. */
export function getUnticked(party: string): string[] {
  try {
    const all = JSON.parse(localStorage.getItem(UNTICKED_KEY) ?? "{}") as Record<string, string[]>;
    return Array.isArray(all[party]) ? all[party] : [];
  } catch {
    return [];
  }
}

export function setUnticked(party: string, members: string[]) {
  try {
    const all = JSON.parse(localStorage.getItem(UNTICKED_KEY) ?? "{}") as Record<string, string[]>;
    if (members.length) all[party] = members;
    else delete all[party];
    localStorage.setItem(UNTICKED_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

/** Which collapsible panel sections the GM left open (closed unless opened once). */
export function getSectionOpen(id: string): boolean {
  try {
    return localStorage.getItem(`obsidian-bestiary:open:${id}`) === "1";
  } catch {
    return false;
  }
}

export function setSectionOpen(id: string, open: boolean) {
  try {
    localStorage.setItem(`obsidian-bestiary:open:${id}`, open ? "1" : "0");
  } catch {
    /* ignore */
  }
}

const MAX_HP_KEY = "obsidian-bestiary:max-hp";

/** Whether new creatures start at their maximum HP instead of the average. */
export function getUseMaxHp(): boolean {
  try {
    return localStorage.getItem(MAX_HP_KEY) === "1";
  } catch {
    return false;
  }
}

export function setUseMaxHp(on: boolean) {
  try {
    localStorage.setItem(MAX_HP_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function getPort(): number {
  try {
    const p = Number(localStorage.getItem(PORT_KEY));
    return Number.isInteger(p) && p > 0 ? p : DEFAULT_PORT;
  } catch {
    return DEFAULT_PORT;
  }
}

export function setPort(port: number) {
  try {
    localStorage.setItem(PORT_KEY, String(port));
  } catch {
    /* ignore */
  }
}

// ------------------------------------------------------------ page <-> background messages

export interface BridgeStatus {
  state: "connected" | "connecting" | "offline" | "player";
  port: number;
  /** Plugin protocol version once connected (parties need 2). */
  protocol?: number;
  vault?: string;
  creatures?: number;
  syncedAt?: number;
  error?: string;
}

export type ChannelMessage =
  | { type: "status"; status: BridgeStatus }
  | { type: "index-updated"; version: string }
  | { type: "get-status" }
  | { type: "reconnect" }
  | { type: "refresh-bestiary" }
  | { type: "show"; name: string }
  | { type: "get-index" }
  | { type: "index"; index: CachedIndex | null }
  | { type: "get-parties" }
  | { type: "parties"; parties: PartiesPayload | null; error?: string }
  | { type: "save-party"; name: string; members: string[] }
  | { type: "delete-party"; name: string }
  | { type: "save-art"; art: Record<string, TokenArt | null> }
  | { type: "get-encounters" }
  | { type: "encounters"; payload: EncountersPayload | null; error?: string }
  | { type: "remove-encounter"; id: string }
  | { type: "save-encounter"; encounter: StagedEncounter }
  | { type: "save-creature-art"; art: Record<string, TokenArt | null> };

/** Same-origin channel between this extension's iframes in this browser tab. */
export function openChannel(onMessage: (msg: ChannelMessage) => void) {
  const channel = new BroadcastChannel("obsidian-bestiary");
  channel.onmessage = (e) => onMessage(e.data as ChannelMessage);
  return {
    post: (msg: ChannelMessage) => channel.postMessage(msg),
    close: () => channel.close(),
  };
}
