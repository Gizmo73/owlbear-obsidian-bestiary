// A `statblock-button` code block: says whether its note is in the bestiary, with a button to change
// that. On sets the property `statblock: inline` and makes the template's plain code block a statblock;
// off sets `statblock: no`. Text in the block is the first button's label.

import { type App, MarkdownRenderChild, Notice, TFile, type Plugin } from "obsidian";
import { findStatblocks, markStatblock } from "../shared/linebreaks";

/** Without the property, a note's statblocks are in the bestiary too. */
const isOn = (app: App, file: TFile) => {
  const properties = app.metadataCache.getFileCache(file)?.frontmatter;
  return !properties || !("statblock" in properties) || properties.statblock === "inline";
};

class StatblockButton extends MarkdownRenderChild {
  constructor(
    el: HTMLElement,
    private app: App,
    private file: TFile,
    private label: string,
  ) {
    super(el);
  }

  onload() {
    void this.draw();
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file.path === this.file.path) void this.draw();
      }),
    );
  }

  private async draw() {
    const text = await this.app.vault.cachedRead(this.file);
    const on = isOn(this.app, this.file);
    const ready = on && findStatblocks(text).length > 0;
    this.containerEl.empty();
    const row = this.containerEl.createDiv({ cls: "obb-actions" });
    row.createEl("strong", { text: ready ? "Using custom statblock" : on ? "Statblock not started" : "Excluding statblock" });
    const button = row.createEl("button", { text: ready ? "Exclude" : this.label });
    button.toggleClass("mod-cta", !ready);
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await (ready ? this.set("no") : this.use());
      } catch (err) {
        button.disabled = false;
        new Notice(`Couldn't change the note: ${(err as Error).message}`, 10000);
      }
    });
  }

  private set(statblock: "inline" | "no") {
    return this.app.fileManager.processFrontMatter(this.file, (properties) => {
      properties.statblock = statblock;
    });
  }

  private async use() {
    await this.set("inline");
    const text = await this.app.vault.process(this.file, (text) => markStatblock(text) ?? text);
    if (!findStatblocks(text).length) {
      new Notice(`${this.file.basename} will be in the bestiary once it has a statblock code block with a name.`);
    }
  }
}

export function registerStatblockButton(plugin: Plugin) {
  plugin.registerMarkdownCodeBlockProcessor("statblock-button", (source, el, ctx) => {
    const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (file instanceof TFile) ctx.addChild(new StatblockButton(el, plugin.app, file, source.trim() || "Use statblock"));
  });
}
