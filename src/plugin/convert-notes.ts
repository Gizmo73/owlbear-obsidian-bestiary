// Settings -> Statblocks -> the converters: rewrite the statblocks in the vault's notes.
// The notes as they were are kept in the backup folder, and it can be undone.

import { App, Modal, Notice, Setting, TFile, parseYaml } from "obsidian";
import { addEnvironment, environments } from "../shared/environment";
import { escapeLineBreaks, mapStatblocks, realLineBreaks } from "../shared/linebreaks";
import { convertLists } from "../shared/proficiency";
import { isBlank } from "../shared/creature";
import { markNpc, nameKey } from "../shared/npc";
import { count as howMany } from "./ui";

interface Converted {
  text: string;
  count: number;
  /** Not converted because the statblock wouldn't read the same afterwards, or has a mistake in it. */
  left: number;
  /** Told beside the note, also if nothing else about it changes. */
  kept?: string[];
}
interface Conversion {
  title: string;
  /** What the notes were is kept in this file. */
  file: string;
  kind: string;
  convert(note: string, frontmatter: Fields | undefined): Converted;
  /** Shown before anything is changed. */
  found(count: number, notes: number, folder: string): string[];
  none: string;
  left(count: number): string;
  /** Above the notes with something in `kept`. */
  kept?: string;
}
interface Kept {
  kind: string;
  createdAt: string;
  notes: Record<string, { before: string; after: string }>;
}
interface Found {
  file: TFile;
  count: number;
}
type Fields = Record<string, unknown>;

/** (Unquoted links are lists to YAML, and a mistake with text after them.) */
const read = (source: string): unknown => parseYaml(escapeLineBreaks(source).replace(/\[\[([^\]]+?)\]\]/g, "<$1>").replace(/\[([^\]]*?)\]\(([^)]+?)\)/g, "<$1 $2>"));

const LINE_BREAKS: Conversion = {
  title: "Convert \\n to line breaks",
  file: "last line break conversion.json",
  kind: "statblock-line-breaks",
  convert(note) {
    let count = 0;
    let left = 0;
    const text = mapStatblocks(note, (source) => {
      const converted = realLineBreaks(source);
      left += converted.kept;
      if (!converted.count) return source;
      try {
        if (JSON.stringify(read(source)) !== JSON.stringify(read(converted.text))) throw new Error("it would change");
      } catch {
        left += converted.count;
        return source;
      }
      count += converted.count;
      return converted.text;
    });
    return { text, count, left };
  },
  found: (count, notes, folder) => [
    `${howMany(count, "\\n")} in the statblocks of ${howMany(notes, "note")} will become real line breaks. The statblocks will look the same. The notes as they are now are kept in "${folder}", so you can undo it here.`,
    "Fantasy Statblocks itself shows these line breaks as spaces, so undo this first if you ever go back to it.",
  ],
  none: "There's no \\n to convert in your statblocks.",
  left: (count) => `${howMany(count, "\\n")} will be left alone: the text after it starts with spaces, or the statblock has a mistake in it.`,
};

const ENVIRONMENT: Conversion = {
  title: "Copy environments into statblocks",
  file: "last environment conversion.json",
  kind: "statblock-environment",
  convert(note, frontmatter) {
    const values = environments(frontmatter?.environment);
    let count = 0;
    let left = 0;
    const text = !values.length
      ? note
      : mapStatblocks(note, (source) => {
          const added = addEnvironment(source, values, read);
          if (added === false) left++;
          if (!added) return source;
          count++;
          return added;
        });
    return { text, count, left };
  },
  found: (count, notes, folder) => [
    `${howMany(count, "statblock")} in ${howMany(notes, "note")} will get the environment from the note's frontmatter. The frontmatter itself stays, as your infobox may use it. The notes as they are now are kept in "${folder}", so you can undo it here.`,
  ],
  none: "Every statblock has its environment already, or its note's frontmatter has none.",
  left: (count) => `${howMany(count, "statblock")} will be left alone because of a mistake in it. Open the note to see what's wrong.`,
};

/** The creature with what it extends; by what's in the block if it isn't in the bestiary. */
function whole(own: Fields): Fields {
  const inherited = [own.extends ?? []].flat(2).map((name) => {
    try {
      return window.FantasyStatblocks?.getCreatureFromBestiary(String(name)) ?? {};
    } catch {
      return {}; // still being read
    }
  });
  const filled = Object.fromEntries(Object.entries(own).filter(([, value]) => !isBlank(value)));
  return Object.assign({}, ...inherited.reverse(), filled);
}

const proficiencyList = (field: "saves" | "skillsaves", what: string, title: string, example: string): Conversion => ({
  title,
  file: `last ${what} conversion.json`,
  kind: `statblock-${what}`,
  convert: (note) => convertLists(note, field, whole, read),
  found: (count, notes, folder) => [
    `${howMany(count, "statblock")} in ${howMany(notes, "note")} will be written like ${example}. The bonuses look the same, and follow the creature's CR and stats from then on. The notes as they are now are kept in "${folder}", so you can undo it here. If you run several converters, undo the last one first.`,
  ],
  none: `There are no ${what} left to convert in your statblocks.`,
  left: (count) => `${howMany(count, "statblock")} will be left alone because of a mistake in it, or something that can't be converted safely.`,
  kept: "These numbers aren't what CR and stats give, so they stay as they are. Each shows what they give, and in brackets how to write it so that it keeps the difference and follows the CR. If one is only out of date, use just the name:",
});
const SAVES = proficiencyList("saves", "saves", "Convert saves to proficiencies", '"saves: [dex, con]"');
const SKILLS = proficiencyList("skillsaves", "skills", "Convert skillsaves to skillprof", '"skillprof: [perception, stealth x2]"');

const named = (names: Set<string>): Conversion => ({
  title: "Mark named characters",
  file: "last npc conversion.json",
  kind: "statblock-npc",
  convert(note) {
    let count = 0;
    let left = 0;
    const text = mapStatblocks(note, (source) => {
      const marked = markNpc(source, names, read);
      if (marked === false) left++;
      if (!marked) return source;
      count++;
      return marked;
    });
    return { text, count, left };
  },
  found: (count, notes, folder) => [
    `${howMany(count, "statblock")} in ${howMany(notes, "note")} will get "npc: true", which keeps them out of random encounters. The notes as they are now are kept in "${folder}", so you can undo it here.`,
  ],
  none: "None of these are left to mark in your statblocks.",
  left: (count) => `${howMany(count, "statblock")} will be left alone because of a mistake in it. Open the note to see what's wrong.`,
});

/** Asks for the names, then goes on as a converter. */
export class NamedCharactersModal extends Modal {
  constructor(
    app: App,
    private folder: string,
  ) {
    super(app);
  }
  onOpen() {
    this.titleEl.setText("Mark named characters");
    this.contentEl.createEl("p", { text: "Paste their names, one on each line. You'll see which notes change first." });
    const area = this.contentEl.createEl("textarea");
    area.rows = 12;
    area.style.width = "100%";
    area.setAttribute("aria-label", "Names");
    new Setting(this.contentEl).addButton((b) =>
      b
        .setButtonText("Find notes")
        .setCta()
        .onClick(() => {
          const names = new Set(area.value.split("\n").map(nameKey).filter(Boolean));
          this.close();
          openConverter(this.app, this.folder, named(names));
        }),
    );
  }
}

class ConvertModal extends Modal {
  constructor(
    app: App,
    private folder: string,
    private conversion: Conversion,
  ) {
    super(app);
  }

  private get path() {
    return `${this.folder}/${this.conversion.file}`;
  }

  async onOpen() {
    this.titleEl.setText(this.conversion.title);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("p", { text: "Looking through your notes…" });
    const found: Found[] = [];
    const kept: { file: TFile; text: string }[] = [];
    let left = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const text = await this.app.vault.cachedRead(file);
      if (!text.includes("statblock")) continue;
      const result = this.conversion.convert(text, this.app.metadataCache.getFileCache(file)?.frontmatter);
      if (result.count) found.push({ file, count: result.count });
      left += result.left;
      if (result.kept?.length) kept.push({ file, text: result.kept.join("; ") });
    }
    const last = await this.last();
    contentEl.empty();

    if (found.length) {
      const total = found.reduce((n, f) => n + f.count, 0);
      for (const text of this.conversion.found(total, found.length, this.folder)) contentEl.createEl("p", { text });
      const list = contentEl.createEl("ul");
      for (const { file, count } of found) list.createEl("li", { text: `${file.path} (${count})` });
    } else {
      contentEl.createEl("p", { text: this.conversion.none });
    }
    if (left) contentEl.createEl("p", { text: this.conversion.left(left) });
    if (kept.length) {
      contentEl.createEl("p", { text: this.conversion.kept });
      const list = contentEl.createEl("ul");
      for (const { file, text } of kept) list.createEl("li", { text: `${file.path}: ${text}` });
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
      console.error(`[owlbear-bestiary-bridge] ${this.conversion.kind}`, err);
      new Notice(`${this.conversion.title}: ${(err as Error).message}`, 10000);
    }
  }

  private async last(): Promise<Kept | null> {
    const { adapter } = this.app.vault;
    if (!(await adapter.exists(this.path))) return null;
    try {
      const data = JSON.parse(await adapter.read(this.path)) as Kept;
      return data.kind === this.conversion.kind ? data : null;
    } catch {
      return null;
    }
  }

  private async convert(files: TFile[]) {
    const { adapter } = this.app.vault;
    const notes: Kept["notes"] = {};
    for (const file of files) {
      const before = await this.app.vault.read(file);
      const after = this.conversion.convert(before, this.app.metadataCache.getFileCache(file)?.frontmatter).text;
      if (after !== before) notes[file.path] = { before, after };
    }
    // Kept before any note changes; without it nothing is converted.
    if (!(await adapter.exists(this.folder))) await adapter.mkdir(this.folder);
    const data: Kept = { kind: this.conversion.kind, createdAt: new Date().toISOString(), notes: { ...(await this.last())?.notes, ...notes } };
    await adapter.write(this.path, JSON.stringify(data, null, 2));
    const { done, skipped } = await this.replace(notes, "before", "after");
    new Notice(`Converted ${howMany(done, "note")}.${skipped.length ? `\n\nChanged in the meantime, so left alone:\n${skipped.join("\n")}` : ""}`, 8000);
  }

  private async undo(last: Kept) {
    const { done, skipped } = await this.replace(last.notes, "after", "before");
    if (!skipped.length) await this.app.vault.adapter.remove(this.path);
    new Notice(`Put back ${howMany(done, "note")}.${skipped.length ? `\n\nEdited, moved or put back since, so left alone:\n${skipped.join("\n")}` : ""}`, 10000);
  }

  /** Swap each note's text, only if it's exactly what we expect. */
  private async replace(notes: Kept["notes"], from: "before" | "after", to: "before" | "after") {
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

/** In the order they're listed in the settings. */
export const CONVERTERS = [
  {
    name: "Convert \\n to Line Breaks",
    desc: "In quoted text, a line break (Shift+Enter) shows as a line break. This replaces every \\n already in your statblocks with a real one.",
    conversion: LINE_BREAKS,
  },
  {
    name: "Copy Environments Into Statblocks",
    desc: "Gives each statblock without an environment the one in its note's frontmatter, so the Bestiary view reads it from the statblock.",
    conversion: ENVIRONMENT,
  },
  {
    name: "Convert Saves to Proficiencies",
    desc: "Writes saves as a list, such as [dex, con]. The bonus is worked out from CR and stats.",
    conversion: SAVES,
  },
  {
    name: "Convert skillsaves to skillprof",
    desc: "The same for skills, under their new name. Expertise is written as \"stealth x2\".",
    conversion: SKILLS,
  },
];
export const openConverter = (app: App, folder: string, conversion: Conversion) => new ConvertModal(app, folder, conversion).open();
