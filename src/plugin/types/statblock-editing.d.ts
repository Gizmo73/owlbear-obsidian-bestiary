// See statblocks.d.ts. The real thing is src/statblocks/editing.ts.
import type { Component } from "obsidian";
import type Statblocks from "#statblocks";
import type { StatblockLayout } from "#statblocks";
import type { Block } from "../../shared/layout-tree";

export interface EditingOptions {
  creature: Record<string, unknown>;
  failed(block: Block, error: unknown): void;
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
export function creatures(): Record<string, unknown>[];
export function saveLayout(plugin: Statblocks, id: string, changes: Partial<StatblockLayout>): Promise<boolean>;
export function withScript<T>(variables: string[], code: string, use: (run: (...values: unknown[]) => unknown) => T): T;
export function defaultDiceRules(): { id: string; regex: string; parser: string; desc?: string }[];
export const styleDefaults: Record<string, string | null>;
