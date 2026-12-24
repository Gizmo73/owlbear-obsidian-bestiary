// The statblock code (src/statblocks, from Fantasy Statblocks) is built by esbuild but not checked by
// this project's stricter tsc. This is the part of it the bridge uses; tsconfig.json points tsc here.
import type { Component, Plugin } from "obsidian";
import type { LayoutBackups } from "../layout-backups";
import type { Block } from "../../shared/layout-tree";
import type { LayoutData } from "../../shared/layouts";

export interface StatblockData extends LayoutData {
  monsters: [string, Record<string, unknown>][];
  [key: string]: unknown;
}

export interface StatblockLayout {
  id: string;
  name: string;
  blocks: Block[];
  cssProperties?: Record<string, unknown>;
  columns?: number;
  columnWidth?: number;
  forceColumns?: boolean;
  diceParsing?: { id: string; regex: string; parser: string; desc?: string }[];
}

export interface StatblockHost extends Plugin {
  loadStatblockData(): StatblockData | null;
  saveStatblockData(data: StatblockData): Promise<void>;
  layoutBackups: LayoutBackups;
  editLayout(id: string): void;
}

export interface CreatureView {
  render(creature: unknown): Promise<void>;
  statblockEl?: HTMLElement;
}

export default class Statblocks extends Component {
  constructor(host: StatblockHost);
  settings: StatblockData;
  /** Dice Roller is there, and dice are switched on. */
  readonly canUseDiceRoller: boolean;
  start(): Promise<void>;
  findCreatureView(): Promise<CreatureView | undefined>;
  openCreatureView(): Promise<CreatureView>;
  manager: {
    initialize(data: StatblockData): void;
    getAllLayouts(): StatblockLayout[];
    getDefaultLayout(): StatblockLayout;
    getLayout(id: string): StatblockLayout | null;
    getFields(layout: StatblockLayout): Map<string, string | undefined>;
  };
  saveMonsters(monsters: Record<string, unknown>[]): Promise<void>;
}
