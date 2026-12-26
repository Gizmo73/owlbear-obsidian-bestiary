// The window that changes an `encounter` block: search the bestiary and count creatures, see how hard it
// is, and have the rest suggested. The note is only written on Save or Insert below.

import { Modal, Notice, TFile, parseYaml } from "obsidian";
import { crText, parseBudgets } from "../shared/difficulty";
import { parseEncounterBlock } from "../shared/encounter";
import { readPicks, removeBlock, renameEncounter, replaceBlock, writeEncounter, type Pick } from "../shared/encounter-text";
import { crew, type Attendance } from "../shared/levels";
import { suggest, type Option, type Target } from "../shared/suggest";
import { blockId, drawDifficulty, partyFor } from "./encounters";
import type OwlbearBestiaryBridge from "./main";
import { iconButton } from "./ui";

export interface Place {
  path: string;
  /** The block's text, and the lines of the note it's within. */
  source: string;
  near: { from: number; to: number } | null;
  /** What the block is called without a name of its own. */
  unnamed: string;
  /** Just put there for this: it goes again if nothing is saved. */
  fresh?: boolean;
}

const SHOWN = 30;
const TARGETS: [Target, string][] = [["easy", "Easy"], ["standard", "Standard"], ["hard", "Hard"]];

/** Chosen in the window before, until Obsidian is restarted. */
const last = { target: "hard" as Target, environment: "", type: "", most: "" };

export class EncounterBuilder extends Modal {
  private picks: Pick[] = [];
  private who: Attendance = {};
  private party: string | undefined;
  private name = "";
  private saved = false;
  private side = "";
  private options: Option[] = [];
  private notes: string[] = [];
  /** Suggested before, so that others come up. */
  private readonly seen = new Set<string>();
  private listEl!: HTMLElement;
  private ratingEl!: HTMLElement;
  private optionsEl!: HTMLElement;
  private foundEl!: HTMLElement;
  private search!: HTMLInputElement;
  private readonly redraw = () => this.drawRating();

  constructor(
    private plugin: OwlbearBestiaryBridge,
    private place: Place,
  ) {
    super(plugin.app);
  }

  /** Says why not if the block can't be changed here. */
  static open(plugin: OwlbearBestiaryBridge, place: Place) {
    const builder = new EncounterBuilder(plugin, place);
    try {
      const block = parseEncounterBlock(parseYaml(place.source));
      builder.name = block.name ?? "";
      builder.party = block.party;
      builder.who = { present: block.present, absent: block.absent };
      builder.picks = readPicks(place.source, parseYaml);
    } catch (err) {
      new Notice(`This encounter can't be opened: ${(err as Error).message}`, 10000);
      return;
    }
    builder.open();
  }

  onOpen() {
    this.titleEl.setText(this.place.fresh ? "New encounter" : "Edit encounter");
    this.modalEl.addClass("obb-builder");
    const { contentEl } = this;
    const name = contentEl.createEl("input", { type: "text", cls: "obb-builder-title", placeholder: `Name (${this.place.unnamed})`, value: this.name });
    name.setAttribute("aria-label", "Name");
    name.addEventListener("input", () => (this.name = name.value.trim()));
    this.listEl = contentEl.createDiv({ cls: "obb-builder-list" });
    this.ratingEl = contentEl.createDiv({ cls: "obb-encounter-rating" });

    contentEl.createEl("h6", { text: "Add creatures" });
    const find = contentEl.createDiv({ cls: "obb-actions" });
    this.search = find.createEl("input", { type: "search", placeholder: "Search your bestiary", cls: "obb-builder-search" });
    this.search.addEventListener("input", () => this.drawFound());
    this.search.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      this.foundEl.querySelector("button")?.click();
    });
    const candidates = this.plugin.candidates();
    const names = (values: string[]) => [...new Set(values.filter(Boolean))].sort().map((v): [string, string] => [v, v[0].toUpperCase() + v.slice(1)]);
    this.dropdown(find, "Environment", [["", "Any environment"], ...names(candidates.flatMap((c) => c.environment))], last.environment, (v) => (last.environment = v));
    this.dropdown(find, "Type", [["", "Any type"], ...names(candidates.map((c) => c.type))], last.type, (v) => (last.type = v));
    this.foundEl = contentEl.createDiv({ cls: "obb-builder-found" });

    contentEl.createEl("h6", { text: "Suggest" });
    const ask = contentEl.createDiv({ cls: "obb-actions" });
    this.dropdown(ask, "Difficulty", TARGETS, last.target, (v) => (last.target = v as Target));
    const side = ask.createEl("input", { type: "text", placeholder: "Allies, e.g. hobgoblin" });
    side.setAttribute("aria-label", "Allies");
    side.addEventListener("input", () => (this.side = side.value));
    const most = ask.createEl("input", { type: "number", placeholder: "Most creatures", cls: "obb-builder-most" });
    most.setAttribute("aria-label", "Most creatures");
    most.min = "1";
    most.value = last.most;
    most.addEventListener("input", () => (last.most = most.value));
    ask.createEl("button", { text: "Suggest" }).addEventListener("click", () => this.suggest());
    this.optionsEl = contentEl.createDiv({ cls: "obb-builder-options" });

    const end = contentEl.createDiv({ cls: "obb-actions obb-builder-end" });
    end.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    const save = end.createEl("button", { text: "Save", cls: "mod-cta" });
    save.addEventListener("click", async () => {
      if (!(await this.write(this.picks))) return;
      this.saved = true;
      this.close();
    });

    this.plugin.encounterRedraws.add(this.redraw);
    this.drawPicks();
    this.drawFound();
  }

  onClose() {
    this.plugin.encounterRedraws.delete(this.redraw);
    this.contentEl.empty();
    if (this.place.fresh && !this.saved) void this.discard();
  }

  private dropdown(parent: HTMLElement, label: string, options: [string, string][], value: string, change: (value: string) => void) {
    const select = parent.createEl("select", { cls: "dropdown" });
    select.setAttribute("aria-label", label);
    for (const [v, text] of options) select.createEl("option", { text }).value = v;
    // What was chosen before may not be there any more.
    select.value = options.some(([v]) => v === value) ? value : options[0][0];
    change(select.value);
    select.addEventListener("change", () => {
      change(select.value);
      this.drawFound();
    });
  }

  // ------------------------------------------------------------ what's in it

  private add(name: string, count = 1, picks = this.picks) {
    const same = picks.find((p) => p.name === name && Object.keys(p.spec ?? {}).every((k) => k === "name" || k === "count"));
    if (same) same.count += count;
    else picks.push({ name, count });
  }

  private changed() {
    this.options = [];
    this.notes = [];
    this.drawPicks();
    this.drawOptions();
  }

  private about(name: string): string {
    const c = this.plugin.candidate(name);
    if (!c) return "not in the bestiary";
    return [c.cr === null ? "no CR" : `CR ${crText(c.cr)}`, c.role, c.npc ? "NPC" : ""].filter(Boolean).join(" · ");
  }

  private drawPicks() {
    this.listEl.empty();
    if (!this.picks.length) this.listEl.createDiv({ cls: "obb-encounter-note", text: "No creatures yet. Add some, or have an encounter suggested." });
    for (const pick of this.picks) {
      const row = this.listEl.createDiv({ cls: "obb-builder-row" });
      iconButton(row, "minus", `One ${pick.name} fewer`, () => {
        if (pick.count > 1) pick.count--;
        else this.picks = this.picks.filter((p) => p !== pick);
        this.changed();
      });
      row.createSpan({ cls: "obb-count", text: String(pick.count) });
      iconButton(row, "plus", `One ${pick.name} more`, () => {
        pick.count++;
        this.changed();
      });
      row.createSpan({ cls: "obb-builder-name", text: pick.name });
      const { hp, ac, hidden, ally } = pick.spec ?? {};
      const extras = [this.about(pick.name), hp === undefined ? "" : `HP ${hp}`, ac === undefined ? "" : `AC ${ac}`, hidden ? "hidden" : "", ally ? "ally" : ""];
      row.createSpan({ cls: "obb-encounter-note", text: extras.filter(Boolean).join(" · ") });
    }
    this.drawRating();
  }

  private drawRating() {
    const creatures = this.picks.map((p) => ({ ...p.spec, name: p.name, count: p.count }));
    drawDifficulty(this.plugin, this.ratingEl, { party: this.party, creatures, ...this.who }, (who) => {
      this.who = who;
      this.drawRating();
    });
  }

  private drawFound() {
    if (!this.foundEl) return; // the choices above it are still being made
    this.foundEl.empty();
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length && !last.environment && !last.type) return;
    const found = this.plugin
      .candidates()
      .filter((c) => words.every((w) => c.name.toLowerCase().includes(w)) && (!last.environment || c.environment.includes(last.environment)) && (!last.type || c.type === last.type));
    const starts = (name: string) => Number(!!words.length && name.toLowerCase().startsWith(words[0]));
    found.sort((a, b) => starts(b.name) - starts(a.name) || a.name.localeCompare(b.name));
    for (const c of found.slice(0, SHOWN)) {
      const b = this.foundEl.createEl("button", { cls: "obb-builder-choice" });
      b.createSpan({ text: c.name });
      b.createEl("small", { text: this.about(c.name) });
      b.addEventListener("click", () => {
        this.add(c.name);
        this.changed();
      });
    }
    if (found.length > SHOWN) this.foundEl.createDiv({ cls: "obb-encounter-note", text: `${found.length - SHOWN} more: type to narrow it down.` });
    if (!found.length) this.foundEl.createDiv({ cls: "obb-encounter-note", text: "Nothing found." });
  }

  // ------------------------------------------------------------ suggestions

  private suggest() {
    const budgets = parseBudgets(this.plugin.settings.budgets);
    const party = partyFor(this.plugin, this.party);
    const there = party && crew(party, this.who, (name) => this.plugin.levelOf(name).level);
    this.options = [];
    if (!budgets || typeof budgets === "string") this.notes = ["Fill in the encounter budgets in the settings first."];
    else if (!party || !there?.level) this.notes = ["Choose a party and fill in its level first."];
    else {
      const picked = this.picks.filter((p) => !p.spec?.ally);
      const wishes = {
        players: there.players,
        level: there.level,
        target: last.target,
        picked,
        side: this.side,
        environment: last.environment,
        type: last.type,
        most: Math.trunc(Number(last.most)) || undefined,
      };
      ({ options: this.options, notes: this.notes } = suggest(this.plugin.candidates(), wishes, budgets, this.seen));
      for (const option of this.options) for (const { name } of option.add) this.seen.add(name);
    }
    this.drawOptions();
  }

  private drawOptions() {
    this.optionsEl.empty();
    for (const text of this.notes) this.optionsEl.createDiv({ cls: "obb-encounter-warning", text });
    for (const option of this.options) {
      const box = this.optionsEl.createDiv({ cls: "obb-builder-option" });
      const head = box.createDiv({ cls: "obb-encounter-head" });
      head.createSpan({ cls: "obb-encounter-title", text: option.title });
      if (option.link) head.createSpan({ cls: "obb-encounter-note", text: `In common: ${option.link}` });
      const list = box.createEl("ul", { cls: "obb-creatures" });
      for (const { name, count } of option.add) {
        const li = list.createEl("li");
        li.createSpan({ text: `${this.picks.length ? "+ " : ""}${count} × ` });
        const link = li.createEl("a", { text: name, href: "#" });
        link.addEventListener("click", (event) => {
          event.preventDefault();
          void this.plugin.showCreature(name);
        });
        li.createSpan({ cls: "obb-encounter-note", text: ` ${this.about(name)}` });
      }
      const withIt = () => {
        const picks = this.picks.map((p) => ({ ...p }));
        for (const { name, count } of option.add) this.add(name, count, picks);
        return picks;
      };
      const actions = box.createDiv({ cls: "obb-actions" });
      actions.createEl("button", { text: "Use this" }).addEventListener("click", () => {
        this.picks = withIt();
        this.changed();
        this.listEl.scrollIntoView({ block: "nearest" });
      });
      const below = actions.createEl("button", { text: "Insert below" });
      below.addEventListener("click", async () => {
        below.disabled = true;
        if (await this.write(null, withIt())) below.setText("Inserted");
        else below.disabled = false;
      });
    }
  }

  // ------------------------------------------------------------ the note

  /** Writes these creatures to the block (null: leaves it), and others to a new block below it. */
  private async write(picks: Pick[] | null, below?: Pick[]): Promise<boolean> {
    const { path, source, near, unnamed } = this.place;
    try {
      const before = parseEncounterBlock(parseYaml(source)).name ?? "";
      const named = this.name === before ? source : renameEncounter(source, this.name);
      const change = picks ? shifted(named, source, picks, this.who) : null;
      const copy = below && shifted(named, source, below, this.who);
      await this.change((text) => {
        let n = 2;
        while (this.name && text.includes(`${this.name} (${n})`)) n++;
        return replaceBlock(text, source, near, change, copy && this.name ? renameEncounter(copy, `${this.name} (${n})`) : copy);
      });
      if (picks) {
        const now = this.name || unnamed;
        await this.plugin.renameEncounter(blockId(path, before || unnamed), { id: blockId(path, now), name: now });
      }
      return true;
    } catch (err) {
      new Notice(`The encounter wasn't saved: ${(err as Error).message}`, 10000);
      return false;
    }
  }

  private async change(edit: (text: string) => string) {
    const file = this.app.vault.getAbstractFileByPath(this.place.path);
    if (!(file instanceof TFile)) throw new Error("The note isn't there any more.");
    await this.plugin.saveOpenNote(this.place.path);
    await this.app.vault.process(file, edit);
  }

  /** Takes the empty block out again. Leaves it if it was changed in the meantime. */
  private async discard() {
    await this.change((text) => removeBlock(text, this.place.source, this.place.near)).catch(() => {});
  }
}

/** The block with these creatures, once its name was changed: that can move its lines. */
function shifted(named: string, source: string, picks: Pick[], who: Attendance) {
  const by = named.split("\n").length - source.split("\n").length;
  return writeEncounter(named, by ? picks.map((p) => (p.line === undefined ? p : { ...p, line: p.line + by })) : picks, who, parseYaml);
}
