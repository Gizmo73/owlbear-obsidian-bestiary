// Putting creatures on the map: "Insert encounter" in the panel and "Add to Owlbear"
// from a statblock. Tokens arrive hidden (not in the fight yet), linked and numbered,
// one row per creature at the centre of the view. A creature without a chosen image gets a
// plain token (./placeholder). Creatures not in the bestiary are placed unlinked.

import OBR, { type Item } from "@owlbear-rodeo/sdk";
import type { CreatureSpec } from "../shared/encounter";
import type { TokenArt } from "../shared/protocol";
import type { BestiarySearch } from "../shared/search";
import { addCombatants, type TheatreState } from "../shared/theatre";
import { nextNumbers, tokenEntryId } from "../shared/turns";
import { artFromItem, buildToken, tokenSize, viewCentre } from "./assets";
import { fitToSquares, sitsOnCorners } from "../shared/tokensize";
import { COMBAT_KEY, TOKEN_KEY, clean, creatureFromEntry, readCombat, readCreature, usedNumbers } from "./common";
import { hasOwnImage, placeholderArt } from "./placeholder";

interface InsertOptions {
  search: BestiarySearch | null;
  /** Saved images by creature name; null: the GM cleared it, so it isn't learned from the map either. */
  art: Record<string, TokenArt | null>;
  /** Persist newly learned images (to the vault, through the plugin). */
  saveArt: (art: Record<string, TokenArt>) => void;
  hidden: boolean;
}

interface InsertResult {
  /** "Goblin ×5", per creature placed. */
  placed: { name: string; count: number; linked: boolean }[];
  /** Creatures placed as plain tokens, having no image yet. */
  plain: string[];
  ids: string[];
}

export async function insertCreatures(specs: CreatureSpec[], opts: InsertOptions): Promise<InsertResult> {
  const result: InsertResult = { placed: [], plain: [], ids: [] };
  const items = await OBR.scene.items.getItems();
  const art = { ...opts.art };
  const learned: Record<string, TokenArt> = {};

  // Each creature by its bestiary name (or as written, if unknown).
  const rows = specs
    .filter((s) => s.count > 0)
    .map((s) => {
      const entry = opts.search?.find(s.name) ?? null;
      return { spec: s, entry, key: entry?.name ?? s.name };
    });

  // Tokens of these creatures already on the map teach us their image (stand-ins don't).
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (c && !c.reskin && art[c.name] === undefined && hasOwnImage(item)) learned[c.name] = art[c.name] = artFromItem(item);
  }

  if (Object.keys(learned).length) opts.saveArt(learned);

  if (!rows.length) return result;
  result.plain = [...new Set(rows.filter((r) => !art[r.key]).map((r) => r.key))];

  // One row per creature, the block centred on the view, snapped to the grid.
  const dpi = await OBR.scene.grid.getDpi();
  const centre = await viewCentre();
  // Large and bigger creatures get a token covering 2×2, 3×3, ... squares (unless it already does).
  const fitted = new Map(rows.map((r) => [r.key, fitToSquares(art[r.key] ?? placeholderArt(r.key), r.entry?.size ?? 1)]));
  const sizes = await Promise.all(rows.map((r) => tokenSize(fitted.get(r.key)!)));
  const rowHeights = sizes.map((s) => Math.max(dpi, s));
  const total = rowHeights.reduce((a, b) => a + b, 0);
  let y = centre.y - total / 2;

  const tokens: Item[] = [];
  const linkedIds: string[] = [];
  for (const [i, { spec, entry, key }] of rows.entries()) {
    const spacing = rowHeights[i];
    const rowY = y + spacing / 2;
    y += spacing;
    const numbers = entry ? nextNumbers(usedNumbers(items, entry.name), spec.count) : [];
    for (let k = 0; k < spec.count; k++) {
      const x = centre.x + (k - (spec.count - 1) / 2) * spacing;
      // Even-sized tokens sit on grid corners, odd-sized ones in the middle of a square.
      const corners = sitsOnCorners(entry?.size ?? 1);
      const position = await OBR.scene.grid.snapPosition({ x, y: rowY }, 1, corners, !corners);
      let metadata: Record<string, unknown> = {};
      if (entry) {
        metadata = { [TOKEN_KEY]: clean({ ...creatureFromEntry(entry, spec), n: numbers[k] }) };
      }
      const token = buildToken(fitted.get(key)!, position, metadata, !opts.hidden);
      if (entry) linkedIds.push(token.id);
      tokens.push(token);
    }
    result.placed.push({ name: key, count: spec.count, linked: !!entry });
  }
  await OBR.scene.items.addItems(tokens);
  result.ids = tokens.map((t) => t.id);
  // Hidden arrivals aren't in the fight yet: hold them until the GM reveals the tokens.
  if (opts.hidden && linkedIds.length) {
    const combat = readCombat(await OBR.scene.getMetadata());
    const ids = linkedIds.map(tokenEntryId);
    await OBR.scene.setMetadata({
      [COMBAT_KEY]: clean({ ...combat, held: [...new Set([...combat.held, ...ids])], pending: [...new Set([...(combat.pending ?? []), ...ids])] }),
    });
  }
  return result;
}

/** Creatures into the theatre list. Unknown creatures can't be added (there's no statblock). */
export function listCreatures(theatre: TheatreState, specs: CreatureSpec[], search: BestiarySearch | null): { theatre: TheatreState; unknown: string[] } {
  const unknown: string[] = [];
  for (const spec of specs) {
    const entry = search?.find(spec.name);
    if (!entry) {
      unknown.push(spec.name);
      continue;
    }
    theatre = addCombatants(theatre, creatureFromEntry(entry, spec), spec.count);
  }
  return { theatre, unknown };
}

/**
 * "Added Goblin ×5, Hobgoblin (hidden); Mystery Beast placed unlinked (not in your bestiary)".
 * `withAdded` false leaves out what went well, for the panel: it only needs to say what didn't.
 */
export function describeInsert(r: InsertResult, hidden: boolean, withAdded = true): string {
  const parts: string[] = [];
  const linked = r.placed.filter((p) => p.linked);
  const unlinked = r.placed.filter((p) => !p.linked);
  const list = (ps: InsertResult["placed"]) => ps.map((p) => (p.count > 1 ? `${p.name} ×${p.count}` : p.name)).join(", ");
  if (withAdded && linked.length) parts.push(`Added ${list(linked)}${hidden ? " (hidden)" : ""}`);
  if (unlinked.length) parts.push(`${list(unlinked)} placed unlinked (not in your bestiary)`);
  if (withAdded && r.plain.length) parts.push(`no image chosen for ${r.plain.join(", ")} yet: pick one in the Obsidian Bestiary panel`);
  if (!parts.length) return withAdded || !r.placed.length ? "Nothing to add." : "";
  return `${parts.join("; ")}.`;
}
