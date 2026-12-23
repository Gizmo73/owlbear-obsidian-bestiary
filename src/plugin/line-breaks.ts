// Settings -> Statblocks -> "Convert \n to line breaks": rewrites the statblocks in the vault's notes.
// The notes as they were are kept in the backup folder, and it can be undone.

import { App, Modal, Notice, Setting, TFile, parseYaml } from "obsidian";
import { escapeLineBreaks, mapStatblocks, realLineBreaks } from "../shared/linebreaks";

interface Conversion {
  kind: "statblock-line-breaks";
  createdAt: string;
  notes: Record<string, { before: string; after: string }>;
}
interface Found {
  file: TFile;
  count: number;
}

const FILE_NAME = "last line break conversion.json";
const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** Convert a note's statblocks. A block that wouldn't read exactly the same afterwards is left alone. */
export function convertNote(note: string): { text: string; count: number; left: number } {
  let count = 0;
  let left = 0;
  const text = mapStatblocks(note, (source) => {
    const converted = realLineBreaks(source);
    left += converted.kept;
    if (!converted.count) return source;
    try {
      const read = (s: string) => JSON.stringify(parseYaml(escapeLineBreaks(s)));
      if (read(source) !== read(converted.text)) throw new Error("it would change");
    } catch {
      left += converted.count;
      return source;
    }
    count += converted.count;
    return converted.text;
  });
  return { text, count, left };
}

export class LineBreaksModal extends Modal {
  constructor(
    app: App,
    private folder: string,
  ) {
    super(app);
  }

  private get path() {
    return `${this.folder}/${FILE_NAME}`;
  }

  async onOpen() {
    this.titleEl.setText("Convert \\n to line breaks");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("p", { text: "Looking through your notes…" });
    const found: Found[] = [];
    let left = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const text = await this.app.vault.cachedRead(file);
      if (!text.includes("\\n") || !text.includes("statblock")) continue;
      const result = convertNote(text);
      if (result.count) found.push({ file, count: result.count });
      left += result.left;
    }
    const last = await this.last();
    contentEl.empty();

    if (found.length) {
      const total = found.reduce((n, f) => n + f.count, 0);
      contentEl.createEl("p", {
        text: `${plural(total, "\\n")} in the statblocks of ${plural(found.length, "note")} will become real line breaks. The statblocks will look the same. The notes as they are now are kept in "${this.folder}", so you can undo it here.`,
      });
      contentEl.createEl("p", { text: "Fantasy Statblocks itself shows these line breaks as spaces, so undo this first if you ever go back to it." });
      const list = contentEl.createEl("ul");
      for (const { file, count } of found) list.createEl("li", { text: `${file.path} (${count})` });
    } else {
      contentEl.createEl("p", { text: "There's no \\n to convert in your statblocks." });
    }
    if (left) {
      contentEl.createEl("p", {
        text: `${plural(left, "\\n")} will be left alone: the text after it starts with spaces, or the statblock has a mistake in it.`,
      });
    }
    const buttons = new Setting(contentEl);
    if (last) buttons.addButton((b) => b.setButtonText("Undo last conversion").onClick(() => this.run(() => this.undo(last))));
    if (found.length) {
      buttons.addButton((b) =>
        b
          .setButtonText("Convert")
          .setCta()
          .onClick(() => this.run(() => this.convert(found.map((f) => f.file)))),
      );
    }
  }

  private async run(action: () => Promise<void>) {
    this.close();
    try {
      await action();
    } catch (err) {
      console.error("[owlbear-bestiary-bridge] line breaks", err);
      new Notice(`Line breaks: ${(err as Error).message}`, 10000);
    }
  }

  private async last(): Promise<Conversion | null> {
    const { adapter } = this.app.vault;
    if (!(await adapter.exists(this.path))) return null;
    try {
      const data = JSON.parse(await adapter.read(this.path)) as Conversion;
      return data.kind === "statblock-line-breaks" ? data : null;
    } catch {
      return null;
    }
  }

  private async convert(files: TFile[]) {
    const { adapter } = this.app.vault;
    const notes: Conversion["notes"] = {};
    for (const file of files) {
      const before = await this.app.vault.read(file);
      const after = convertNote(before).text;
      if (after !== before) notes[file.path] = { before, after };
    }
    // Kept before any note changes; without it nothing is converted.
    if (!(await adapter.exists(this.folder))) await adapter.mkdir(this.folder);
    const data: Conversion = { kind: "statblock-line-breaks", createdAt: new Date().toISOString(), notes: { ...(await this.last())?.notes, ...notes } };
    await adapter.write(this.path, JSON.stringify(data, null, 2));
    const { done, skipped } = await this.replace(notes, "before", "after");
    new Notice(`Converted ${plural(done, "note")}.${skipped.length ? `\n\nChanged in the meantime, so left alone:\n${skipped.join("\n")}` : ""}`, 8000);
  }

  private async undo(last: Conversion) {
    const { done, skipped } = await this.replace(last.notes, "after", "before");
    if (!skipped.length) await this.app.vault.adapter.remove(this.path);
    new Notice(`Put back ${plural(done, "note")}.${skipped.length ? `\n\nEdited, moved or put back since, so left alone:\n${skipped.join("\n")}` : ""}`, 10000);
  }

  /** Swap each note's text, only if it's exactly what we expect. */
  private async replace(notes: Conversion["notes"], from: "before" | "after", to: "before" | "after") {
    let done = 0;
    const skipped: string[] = [];
    for (const [path, note] of Object.entries(notes)) {
      const file = this.app.vault.getAbstractFileByPath(path);
      let swapped = false;
      if (file instanceof TFile) {
        await this.app.vault.process(file, (text) => {
          swapped = text === note[from];
          return swapped ? note[to] : text;
        });
      }
      if (swapped) done++;
      else skipped.push(path);
    }
    return { done, skipped };
  }
}
