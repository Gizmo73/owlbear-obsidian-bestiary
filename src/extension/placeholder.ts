// Plain tokens: what a character or creature without a chosen image gets on the map. They link,
// number and take HP like any other token, and are given an image once one is chosen.

import OBR, { buildImage, type Image, isImage, type Item } from "@owlbear-rodeo/sdk";
import type { TokenArt } from "../shared/protocol";
import { fitToSquares } from "../shared/tokensize";
import { asset, makeWriteGuard, readCreature, readPc, setLabel } from "./common";

const FILE = "placeholder-token.png";

/** Whose token it is: a character, or every token of a creature. */
export interface Target {
  kind: "pc" | "creature";
  name: string;
}

/** A plain token one square across, with the name on its name plate. */
export function placeholderArt(name: string): TokenArt {
  const image = { url: asset(FILE), mime: "image/png", width: 300, height: 300 };
  const grid = { dpi: 300, offset: { x: 150, y: 150 } };
  const { text, textItemType } = buildImage(image, grid).build();
  setLabel(text, name);
  return { name, image, grid, scale: { x: 1, y: 1 }, rotation: 0, text, textItemType };
}

const isPlaceholder = (item: Image) => !!item.image?.url?.endsWith(`/${FILE}`);

/** A token with a picture of its own, which can be remembered for whoever it is. */
export const hasOwnImage = (item: Item): item is Image => isImage(item) && !!item.image?.url && !isPlaceholder(item);

/** Whose plain token this is; null for tokens with a picture, and for stand-ins (their picture isn't the creature's). */
export function placeholderFor(item: Item): Target | null {
  if (!isImage(item) || !isPlaceholder(item)) return null;
  const pc = readPc(item.metadata);
  if (pc) return { kind: "pc", name: pc };
  const creature = readCreature(item.metadata);
  if (creature?.reskin) return null;
  return { kind: "creature", name: creature?.name ?? item.name }; // not in the bestiary: placed unlinked, under its name
}

const guard = makeWriteGuard();

/** Give the plain tokens among `items` their image, where `lookup` has one. Only the picture changes: HP, link and name stay. */
export async function dressPlaceholders(items: Item[], lookup: (target: Target) => { art: TokenArt; squares: number } | null) {
  const found = new Map<string, TokenArt>();
  for (const item of items) {
    const target = placeholderFor(item);
    const image = target && lookup(target);
    if (image && guard(item.id)) found.set(item.id, fitToSquares(image.art, image.squares));
  }
  if (!found.size) return;
  await OBR.scene.items.updateItems([...found.keys()], (drafts) => {
    for (const d of drafts) {
      const art = found.get(d.id);
      if (!art || !isImage(d)) continue;
      d.image = { ...art.image };
      d.grid = { dpi: art.grid.dpi, offset: { ...art.grid.offset } };
      d.scale = { ...art.scale };
      d.rotation = art.rotation;
    }
  });
}
