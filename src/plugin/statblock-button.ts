// A `statblock-button` code block: a button that puts its note in the bestiary, by setting the
// property `statblock: inline`. Text in the block is the button's label.

import { type App, MarkdownRenderChild, Notice, TFile, type Plugin } from "obsidian";

const isOn = (app: App, file: TFile) => app.metadataCache.getFileCache(file)?.frontmatter?.statblock === "inline";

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
    this.draw();
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file.path === this.file.path) this.draw();
      }),
    );
  }

  /** Nothing once it's on. */
  private draw() {
    this.containerEl.empty();
    if (isOn(this.app, this.file)) return;
    const button = this.containerEl.createEl("button", { text: this.label, cls: "mod-cta" });
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await this.app.fileManager.processFrontMatter(this.file, (properties) => {
          properties.statblock = "inline";
        });
        const text = await this.app.vault.read(this.file);
        const hasBlock = /^```[^\S\r\n]*statblock\s?\n/m.test(text);
        new Notice(hasBlock ? `${this.file.basename} now uses its own statblock.` : `${this.file.basename} will be in the bestiary once it has a statblock code block with a name.`);
      } catch (err) {
        button.disabled = false;
        new Notice(`Couldn't change the note's properties: ${(err as Error).message}`, 10000);
      }
    });
  }
}

export function registerStatblockButton(plugin: Plugin) {
  plugin.registerMarkdownCodeBlockProcessor("statblock-button", (source, el, ctx) => {
    const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (file instanceof TFile) ctx.addChild(new StatblockButton(el, plugin.app, file, source.trim() || "Add to bestiary"));
  });
}
