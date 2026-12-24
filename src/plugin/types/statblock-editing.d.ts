// See statblocks.d.ts. The real thing is src/statblocks/editing.ts.
import type { Component } from "obsidian";
import type Statblocks from "#statblocks";
import type { StatblockLayout } from "#statblocks";
import type { Block } from "../../shared/layout-tree";

export interface EditingOptions {
  describe(block: Block): string;
  isSample(block: Block): boolean;
}
export function drawStatblock(
  plugin: Statblocks,
  container: HTMLElement,
  monster: Record<string, unknown>,
  layout: StatblockLayout,
  editing?: EditingOptions,
): Component;
export function newBlock(type: string): Block;
export function openBlockOptions(plugin: Statblocks, block: Block, layout: string, saved: (block: Block) => void): void;
export function creatures(): Record<string, unknown>[];
export function saveLayout(plugin: Statblocks, id: string, blocks: Block[], css?: Record<string, unknown>): Promise<boolean>;
export const styleDefaults: Record<string, string | null>;
