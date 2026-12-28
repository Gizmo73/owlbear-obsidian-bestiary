// Finding, moving, adding and removing the blocks of a layout, for the layout editor.

import { isBlank } from "./creature";

export interface Block {
  type: string;
  id: string;
  properties?: string[];
  nested?: Block[];
  conditions?: { condition: string; nested: Block[] }[];
  [key: string]: unknown;
}

/** Where a block is, or could go: a place in the list of `parent` (null: the layout itself). */
export interface Target {
  parent: string | null;
  index: number;
}

interface Place {
  block: Block;
  list: Block[];
  index: number;
  /** The blocks around it, outermost first. */
  parents: Block[];
  /** The one group that a collapsible or a condition always has: it stays where it is. */
  fixed: boolean;
}

/** Blocks others can be put in. (A collapsible or condition is filled through the group inside it.) */
export const isContainer = (b: Block) => (b.type === "group" || b.type === "inline") && !isDivider(b);
/** A group with nothing but the line after it. */
export const isDivider = (b: Block) => b.type === "group" && !!b.hasRule && !b.nested?.length && isBlank(b.heading);

const listsIn = (b: Block): Block[][] => [...(b.nested ? [b.nested] : []), ...(b.conditions ?? []).map((c) => c.nested ?? [])];

export function* places(list: Block[], parents: Block[] = []): Generator<Place> {
  const around = parents.at(-1);
  const fixed = around?.type === "collapse" || around?.type === "ifelse";
  for (const [index, block] of list.entries()) {
    yield { block, list, index, parents, fixed };
    for (const inner of listsIn(block)) yield* places(inner, [...parents, block]);
  }
}

export function find(blocks: Block[], id: string | null): Place | null {
  if (id === null) return null;
  for (const place of places(blocks)) if (place.block.id === id) return place;
  return null;
}

/** Every block needs an ID of its own to be picked (changes `blocks`). */
export function giveIds(blocks: Block[], newId: () => string): void {
  const used = new Set<string>();
  for (const { block } of places(blocks)) {
    if (!block.id || used.has(block.id)) block.id = newId();
    used.add(block.id);
  }
}

const listOf = (blocks: Block[], parent: string | null): Block[] | null => {
  if (parent === null) return blocks;
  const block = find(blocks, parent)?.block;
  return block && isContainer(block) ? (block.nested ??= []) : null;
};

/** These change `blocks`, and return whether they did. */
export function insert(blocks: Block[], block: Block, target: Target): boolean {
  const list = listOf(blocks, target.parent);
  list?.splice(target.index, 0, block);
  return !!list;
}

export function remove(blocks: Block[], id: string): boolean {
  const place = find(blocks, id);
  if (!place || place.fixed) return false;
  place.list.splice(place.index, 1);
  return true;
}

export function canMove(blocks: Block[], id: string, target: Target): boolean {
  const place = find(blocks, id);
  if (!place || place.fixed) return false;
  if (target.parent !== null) {
    const into = find(blocks, target.parent);
    if (!into || !isContainer(into.block) || into.block === place.block || into.parents.includes(place.block)) return false;
  }
  // Just before or after itself is where it already is.
  return !(listOf(blocks, target.parent) === place.list && (target.index === place.index || target.index === place.index + 1));
}

/** `target.index` counts the block itself, if it's in that list. */
export function move(blocks: Block[], id: string, target: Target): boolean {
  if (!canMove(blocks, id, target)) return false;
  const { block, list, index } = find(blocks, id)!;
  const to = listOf(blocks, target.parent)!;
  list.splice(index, 1);
  to.splice(target.index - (to === list && index < target.index ? 1 : 0), 0, block);
  return true;
}

export type Step = "up" | "down" | "in" | "out";

/** Where a button would take a block; null if it can't go that way. */
export function step(blocks: Block[], id: string, way: Step): Target | null {
  const place = find(blocks, id);
  if (!place || place.fixed) return null;
  const { list, index, parents } = place;
  const parent = parents.at(-1)?.id ?? null;
  if (way === "up") return index > 0 ? { parent, index: index - 1 } : null;
  if (way === "down") return index < list.length - 1 ? { parent, index: index + 2 } : null;
  if (way === "in") {
    const above = inside(list[index - 1]);
    if (above) return { parent: above.id, index: above.nested?.length ?? 0 };
    const below = inside(list[index + 1]);
    return below ? { parent: below.id, index: 0 } : null;
  }
  // Out of the group; if that group is fixed, out of what it's in.
  for (const around of [...parents].reverse()) {
    const outer = find(blocks, around.id)!;
    if (!outer.fixed) return { parent: outer.parents.at(-1)?.id ?? null, index: outer.index + 1 };
  }
  return null;
}

/** The group that something put "in" this block goes to. */
function inside(block: Block | undefined): Block | null {
  if (!block) return null;
  if (isContainer(block)) return block;
  if (block.type === "collapse" || block.type === "ifelse") return inside(listsIn(block)[0]?.[0]);
  return null;
}

// ------------------------------------------------------------ names

const TYPES: Record<string, string> = {
  group: "Group", inline: "Row", ifelse: "Only if", collapse: "Collapsible", javascript: "Script", layout: "Layout", action: "Button",
  abilities: "Ability table", heading: "Heading", image: "Image", property: "Property", saves: "Saves", spells: "Spells",
  subheading: "Subheading", table: "Table", text: "Text", traits: "Traits",
};
export const typeName = (b: Block) => (isDivider(b) ? "Divider" : (TYPES[b.type] ?? b.type));
/** "damage_immunities" -> "Damage immunities", "spellsNotes" -> "Spells Notes" */
export function fieldName(field: string): string {
  const words = field.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return /^(ac|hp|cr)\b/i.test(words) ? words.slice(0, 2).toUpperCase() + words.slice(2) : words.charAt(0).toUpperCase() + words.slice(1);
}
/** What to call a block in the editor: its label or heading, its field, or its kind. */
export function blockName(b: Block): string {
  const label = [b.display, b.headingProp ? null : b.heading].find((v) => typeof v === "string" && v.trim());
  if (label) return String(label).trim();
  if (b.type === "group" || b.type === "inline" || b.type === "abilities") return typeName(b);
  if (typeof b.text === "string" && b.text.trim()) return b.text.trim().slice(0, 30);
  return b.properties?.find(Boolean) ? fieldName(b.properties.find(Boolean)!) : typeName(b);
}

// ------------------------------------------------------------ undo

/** Versions of a layout's blocks. */
export class History<T> {
  private past: string[] = [];
  private future: string[] = [];
  private now: string;
  private merging: string | null = null;

  constructor(state: T) {
    this.now = JSON.stringify(state);
  }
  /** Note a change. Changes in a row with the same `merge` (typing in one box) are undone together. */
  push(state: T, merge: string | null = null): void {
    const next = JSON.stringify(state);
    if (next === this.now) return;
    if (merge === null || merge !== this.merging) this.past.push(this.now);
    this.merging = merge;
    this.now = next;
    this.future = [];
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  undo(): T {
    if (this.canUndo) {
      this.future.push(this.now);
      this.now = this.past.pop()!;
    }
    this.merging = null;
    return JSON.parse(this.now);
  }
  redo(): T {
    if (this.canRedo) {
      this.past.push(this.now);
      this.now = this.future.pop()!;
    }
    this.merging = null;
    return JSON.parse(this.now);
  }
}

// ------------------------------------------------------------ fields

/** How a field is normally shown, with something to show where a creature has none. */
export const FIELDS: Record<string, { type: string; sample: unknown }> = {
  name: { type: "heading", sample: "Creature name" },
  image: { type: "image", sample: null },
  size: { type: "property", sample: "Medium" },
  type: { type: "property", sample: "humanoid" },
  subtype: { type: "property", sample: "any race" },
  alignment: { type: "property", sample: "neutral" },
  cr: { type: "property", sample: "3" },
  cr_role: { type: "property", sample: "Role" },
  ac: { type: "property", sample: 15 },
  ac_mod: { type: "property", sample: "natural armor" },
  hp: { type: "property", sample: 52 },
  hit_dice: { type: "property", sample: "8d8 + 16" },
  speed: { type: "property", sample: "30 ft." },
  stats: { type: "abilities", sample: [16, 14, 15, 10, 12, 8] },
  saves: { type: "saves", sample: [{ dexterity: 5 }, { wisdom: 4 }] },
  skillprof: { type: "saves", sample: [{ perception: 4 }, { stealth: 5 }] },
  senses: { type: "property", sample: "darkvision 60 ft." },
  languages: { type: "property", sample: "Common" },
  damage_vulnerabilities: { type: "property", sample: "fire" },
  damage_resistances: { type: "property", sample: "cold" },
  damage_immunities: { type: "property", sample: "poison" },
  condition_immunities: { type: "property", sample: "poisoned" },
  spells: { type: "spells", sample: ["Sample spellcasting text:", { "Cantrips (at will)": "light, mage hand" }] },
  ...Object.fromEntries(
    ["traits", "actions", "bonus_actions", "reactions", "legendary_actions", "mythic_actions", "villain_actions", "battlefield_actions", "lair_actions", "regional_effects"].map(
      (f) => [f, { type: "traits", sample: [{ name: "Sample", desc: `This is where ${f.replace(/_/g, " ")} go.` }] }],
    ),
  ),
  legendary_description: { type: "text", sample: "Sample text about legendary actions." },
  mythic_description: { type: "text", sample: "Sample text about mythic actions." },
  villain_description: { type: "text", sample: "Sample text about villain actions." },
  tactics: { type: "text", sample: "Sample tactics." },
};

/** Blocks that show a list, and a field with a sample for one. */
const LISTS: Record<string, string> = { traits: "traits", saves: "saves", spells: "spells", abilities: "stats", table: "stats" };

/** How to show a field, going by what a creature has in it if it isn't a usual one. */
export function fieldType(field: string, value?: unknown): string {
  if (Object.hasOwn(FIELDS, field)) return FIELDS[field].type;
  if (!Array.isArray(value)) return "property";
  return value.some((v) => v && typeof v === "object" && "name" in v) ? "traits" : "property";
}

/**
 * The creature with samples in the fields it doesn't have. `fields` are the layout's, with how each is
 * shown. Those only a script reads (undefined) stay empty: a sample would turn up inside a real line.
 */
export function withSamples(creature: Record<string, unknown>, fields: Map<string, string | undefined>) {
  const filled = { ...creature };
  const sampled = new Set<string>();
  for (const [field, type] of fields) {
    if (!field || !type || !isBlank(creature[field])) continue;
    const known = Object.hasOwn(FIELDS, field) ? FIELDS[field] : null;
    const needsList = Object.hasOwn(LISTS, type);
    let sample: unknown = known?.sample ?? null;
    if (needsList && !Array.isArray(sample)) sample = FIELDS[LISTS[type]].sample;
    else if (!known && type !== "image") sample = `Sample ${fieldName(field).toLowerCase()}`;
    if (sample === null) continue;
    filled[field] = structuredClone(sample);
    sampled.add(field);
  }
  return { creature: filled, sampled };
}

/** The creature that shows the most of a layout. */
export function fullest(creatures: Record<string, unknown>[], fields: Iterable<string>): Record<string, unknown> | null {
  const names = [...fields];
  let best: Record<string, unknown> | null = null;
  let most = -1;
  for (const c of creatures) {
    const count = names.filter((f) => !isBlank(c[f])).length;
    if (count > most) [best, most] = [c, count];
  }
  return best;
}
