// See statblocks.d.ts.
import type { App } from "obsidian";
import type Statblocks from "#statblocks";

export default class StatblockSettingTab {
  constructor(app: App, statblocks: Statblocks);
  containerEl: HTMLElement;
  display(): Promise<void>;
  hide(): void;
}
