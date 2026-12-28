// Statblock layouts: keeping their IDs unique, and snapshots so an edit or delete can be undone.
// No Obsidian imports, so test/unit.mjs can run it.

interface StoredLayout {
  id: string;
  name: string;
  blocks: unknown[];
  [key: string]: unknown;
}

/** The parts of the statblock settings that describe layouts. */
export interface LayoutData {
  /** ID of the default layout. */
  default?: string;
  layouts: StoredLayout[];
  /** Built-in layouts that were edited or removed, by ID. */
  defaultLayouts: Record<string, StoredLayout>;
}

export type SnapshotReason = "startup" | "before-change" | "before-import" | "manual";

export interface LayoutSnapshot extends LayoutData {
  kind: "statblock-layouts";
  version: 1;
  createdAt: string;
  reason: SnapshotReason;
}

const REASONS: SnapshotReason[] = ["startup", "before-change", "before-import", "manual"];

/** What the layout editor calls a layout that was never given a name. */
const UNNAMED = "New Layout";

// Not crypto.randomUUID: it only exists in secure contexts, which a mobile web view may not be.
const newLayoutId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function uniqueName(name: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  if (!names.has(name)) return name;
  let n = 2;
  while (names.has(`${name} (${n})`)) n++;
  return `${name} (${n})`;
}

/**
 * Give every custom layout its own ID (changes `data`). Fantasy Statblocks finds, draws and deletes
 * layouts by ID, so two sharing one are drawn as one and deleted together.
 *
 * The layout that was being drawn (the last one) keeps the ID, and with it the "default layout"
 * setting. With `adoptUnnamed`, a "New Layout" sharing its ID with one named layout is taken to be the
 * newer edit of it: it takes over the name (so notes that ask for it by name get it) and the other
 * becomes "<name> (old)".
 *
 * Returns a line for each thing changed.
 */
export function repairLayoutIds(data: LayoutData, options: { adoptUnnamed?: boolean; reserved?: Iterable<string> } = {}): string[] {
  const changes: string[] = [];
  const used = new Set(options.reserved ?? []);
  const groups = new Map<string, StoredLayout[]>();
  for (const layout of data.layouts) {
    const key = layout.id || "";
    groups.set(key, [...(groups.get(key) ?? []), layout]);
  }
  for (const [id, group] of groups) {
    let keeper = group[group.length - 1];
    const unnamed = group.filter((l) => l.name === UNNAMED);
    if (options.adoptUnnamed && group.length === 2 && unnamed.length === 1) {
      keeper = unnamed[0];
      const older = group.find((l) => l !== keeper)!;
      const name = older.name;
      older.name = uniqueName(`${name} (old)`, data.layouts.map((l) => l.name));
      keeper.name = name;
      changes.push(`"${UNNAMED}" is now "${name}"; the previous "${name}" is now "${older.name}"`);
    }
    for (const layout of group) {
      if (layout === keeper && id && !used.has(id)) {
        used.add(id);
        continue;
      }
      layout.id = newLayoutId();
      used.add(layout.id);
      if (layout !== keeper && layout.name === keeper.name) {
        layout.name = uniqueName(layout.name, data.layouts.map((l) => l.name));
      }
      changes.push(`"${layout.name}" has its own ID`);
    }
  }
  return changes;
}

/** The layouts as text, to tell whether anything changed. */
export function layoutState(data: LayoutData): string {
  return JSON.stringify({ default: data.default, layouts: data.layouts, defaultLayouts: data.defaultLayouts });
}

/** Nothing worth backing up: no custom layouts and no edited built-in ones. */
export function hasOwnLayouts(data: LayoutData): boolean {
  return data.layouts.length > 0 || Object.values(data.defaultLayouts).some((l) => l.edited);
}

export function makeSnapshot(state: string, reason: SnapshotReason, now: Date): LayoutSnapshot {
  return { kind: "statblock-layouts", version: 1, createdAt: now.toISOString(), reason, ...(JSON.parse(state) as LayoutData) };
}

/** Read a snapshot file; null if it isn't one. */
export function parseSnapshot(text: string): LayoutSnapshot | null {
  try {
    const s = JSON.parse(text) as LayoutSnapshot;
    if (s?.kind !== "statblock-layouts" || !Array.isArray(s.layouts)) return null;
    return { ...s, defaultLayouts: s.defaultLayouts ?? {} };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ files

const FILE = /^layouts \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}-\d{3} ([a-z-]+)\.json$/;

/** "layouts 2026-12-23 19-53-20-042 startup.json" (local time, so names sort by age). */
export function snapshotFileName(reason: SnapshotReason, now: Date): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const day = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  const time = [pad(now.getHours()), pad(now.getMinutes()), pad(now.getSeconds()), pad(now.getMilliseconds(), 3)].join("-");
  return `layouts ${day} ${time} ${reason}.json`;
}

/** Snapshot files among `names`, newest first. */
export function snapshotFiles(names: string[]): string[] {
  return names.filter((n) => FILE.test(n)).sort().reverse();
}

/**
 * Files to delete so `keep` of each kind are left. Kinds are counted apart so that an evening of
 * edits can't push out the snapshots from earlier restarts. Manual ones are never removed.
 */
export function snapshotsToPrune(names: string[], keep: number): string[] {
  const files = snapshotFiles(names);
  return REASONS.filter((r) => r !== "manual").flatMap((r) => files.filter((f) => FILE.exec(f)?.[1] === r).slice(keep));
}

// ------------------------------------------------------------ restore

const sameLayout = (a: StoredLayout, b: StoredLayout) => {
  const body = ({ id: _id, name: _name, ...rest }: StoredLayout) => JSON.stringify(rest);
  return body(a) === body(b);
};

/**
 * Add one layout back without touching the others (changes `data`). If its name or ID is in use, it
 * comes back as "<name> (<label>)". Null if an identical layout is already there.
 */
export function addLayoutBack(data: LayoutData, layout: StoredLayout, label: string): StoredLayout | null {
  if (data.layouts.some((l) => l.name === layout.name && sameLayout(l, layout))) return null;
  const copy = clone(layout);
  const names = data.layouts.map((l) => l.name);
  if (names.includes(copy.name)) copy.name = uniqueName(`${copy.name} (${label})`, names);
  // An edited built-in layout comes back as a custom one: the built-in keeps its ID.
  const builtIn = "edited" in copy || "removed" in copy || copy.id in data.defaultLayouts;
  if (builtIn || data.layouts.some((l) => l.id === copy.id)) copy.id = newLayoutId();
  delete copy.edited;
  delete copy.removed;
  updateFields({ layouts: [copy], defaultLayouts: {} });
  data.layouts.push(copy);
  return copy;
}

/** Put every layout back as it was in the snapshot (changes `data`). */
export function restoreSnapshot(data: LayoutData, snapshot: LayoutSnapshot): void {
  data.layouts = clone(snapshot.layouts);
  data.defaultLayouts = clone(snapshot.defaultLayouts);
  if (snapshot.default) data.default = snapshot.default;
  updateFields(data);
  repairLayoutIds(data); // older snapshots may hold layouts from before the IDs were repaired
}

// ------------------------------------------------------------ fields that changed

/** Bring blocks up to date with the fields there are now (changes `data`). Returns whether any needed it. */
export function updateFields(data: Pick<LayoutData, "layouts" | "defaultLayouts">): boolean {
  return [renameSkillBlocks(data), splitBattlefieldActions(data)].some(Boolean);
}

/** `skillsaves` is now `skillprof`. */
function renameSkillBlocks(data: Pick<LayoutData, "layouts" | "defaultLayouts">): boolean {
  let changed = false;
  const walk = (blocks: unknown) => {
    for (const block of Array.isArray(blocks) ? (blocks as AnyBlock[]) : []) {
      const fields = block?.properties;
      if (Array.isArray(fields) && fields.includes("skillsaves")) {
        block.properties = [...new Set(fields.map((f) => (f === "skillsaves" ? "skillprof" : f)))];
        changed = true;
      }
      walk(block?.nested);
      for (const condition of (block?.conditions as AnyBlock[] | undefined) ?? []) walk(condition.nested);
    }
  };
  for (const layout of [...data.layouts, ...Object.values(data.defaultLayouts)]) walk(layout.blocks);
  return changed;
}

/**
 * Battlefield actions used to be lair actions under another heading. Now they have a field: that block
 * shows it, and lair actions get one of their own that looks the same.
 */
function splitBattlefieldActions(data: Pick<LayoutData, "layouts" | "defaultLayouts">): boolean {
  let changed = false;
  const walk = (blocks: unknown) => {
    if (!Array.isArray(blocks)) return;
    for (const block of [...(blocks as AnyBlock[])]) {
      const fields = block?.properties;
      if (Array.isArray(fields) && fields.join() === "lair_actions" && /^\s*battlefield actions?\s*$/i.test(String(block.heading ?? ""))) {
        blocks.splice(blocks.indexOf(block) + 1, 0, { ...clone(block), id: newLayoutId(), heading: "Lair Actions" });
        block.properties = ["battlefield_actions"];
        changed = true;
      }
      walk(block?.nested);
      for (const condition of (block?.conditions as AnyBlock[] | undefined) ?? []) walk(condition.nested);
    }
  };
  for (const layout of [...data.layouts, ...Object.values(data.defaultLayouts)]) walk(layout.blocks);
  return changed;
}

// ------------------------------------------------------------ ability table

/** Looks of the ability table block where the layout doesn't say otherwise. */
export const ABILITY_TABLE = { labelSize: 1, headerSize: 0.5, textSize: 1, gap: 5, padding: 5 };

type AnyBlock = Record<string, unknown>;

/**
 * Replace the ability table some layouts draw with a script by the standard block, keeping its colours
 * and sizes (changes `data`). Returns the names of the layouts it changed.
 */
export function convertAbilityTables(data: LayoutData): string[] {
  const walk = (blocks: unknown): boolean => {
    if (!Array.isArray(blocks)) return false;
    let changed = false;
    for (const [i, block] of (blocks as AnyBlock[]).entries()) {
      const table = block?.type === "javascript" ? abilityTable(block) : null;
      if (table) {
        blocks[i] = table;
        changed = true;
      }
      if (walk(block?.nested)) changed = true;
      for (const condition of (block?.conditions as AnyBlock[] | undefined) ?? []) if (walk(condition.nested)) changed = true;
    }
    return changed;
  };
  return [...data.layouts, ...Object.values(data.defaultLayouts)].filter((l) => walk(l.blocks)).map((l) => l.name);
}

function abilityTable(block: AnyBlock): AnyBlock | null {
  const code = String(block.code ?? "");
  const known = ["stat-table", "ability-abbr-cell", "modifier-cell", "saving-throw-cell", '["Str", "Dex", "Con", "Int", "Wis", "Cha"]'];
  if (!known.every((part) => code.includes(part))) return null;
  const find = (pattern: RegExp) => pattern.exec(code)?.[1];
  const number = (pattern: RegExp, fallback: number) => Number(find(pattern) ?? fallback);
  return {
    type: "abilities",
    id: block.id,
    properties: ["stats"],
    savesProperty: "saves",
    conditioned: true,
    modifierColor: find(/modCol\s*=\s*["'](#[\da-f]{3,8})["']/i),
    saveColor: find(/saveCol\s*=\s*["'](#[\da-f]{3,8})["']/i),
    headerSize: number(/th\.header-cell\s*\{[^}]*font-size:\s*([\d.]+)em/, ABILITY_TABLE.headerSize),
    gap: number(/border:\s*([\d.]+)px/, ABILITY_TABLE.gap),
    padding: number(/padding:\s*([\d.]+)px/, ABILITY_TABLE.padding),
  };
}
