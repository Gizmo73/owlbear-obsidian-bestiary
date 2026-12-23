// "Bestiary" view for Bases. The base's own filters choose the notes; what's shown, sorted and filtered
// comes from their statblocks, which Bases itself can't read.

import * as obsidian from "obsidian";
import { Keymap, debounce, setIcon, type BasesPropertyId, type BasesView, type QueryController } from "obsidian";
import type OwlbearBestiaryBridge from "./main";
import {
  COLUMNS,
  NO_FILTERS,
  filterChoices,
  filterRows,
  sortRows,
  toRow,
  type Column,
  type Filters,
  type Row,
} from "../shared/bestiary-view";

const VIEW = "owlbear-bestiary";
const EVENTS = ["resolved", "updated"].map((e) => `fantasy-statblocks:bestiary:${e}`);

export function registerBestiaryView(plugin: OwlbearBestiaryBridge) {
  if (typeof plugin.registerBasesView !== "function") return; // Obsidian before 1.10
  let View: (new (controller: QueryController, parent: HTMLElement) => BasesView) | undefined;
  plugin.registerBasesView(VIEW, {
    name: "Bestiary",
    icon: "skull",
    // The class it extends isn't there in older versions, so it's only made when needed.
    factory: (controller, parent) => new (View ??= bestiaryView(plugin))(controller, parent),
  });
}

const bestiaryView = (plugin: OwlbearBestiaryBridge) =>
  class BestiaryView extends obsidian.BasesView {
    type = VIEW;
    private el: HTMLElement;
    private bar: HTMLElement;
    private table: HTMLElement;
    private rows: Row[] = [];
    private filters: Filters = { ...NO_FILTERS };
    private sort: { column: Column; descending: boolean } = { column: "name", descending: false };
    /** The choices the filters were built with, to leave them alone (and open) when nothing changed. */
    private built = "";

    constructor(controller: QueryController, parent: HTMLElement) {
      super(controller);
      this.el = parent.createDiv("bestiary-view");
      const top = this.el.createDiv("bestiary-view-top");
      const search = top.createEl("input", { type: "search", placeholder: "Search creatures", cls: "bestiary-view-search" });
      search.addEventListener("input", () => {
        this.filters.search = search.value;
        this.renderTable();
      });
      this.bar = top.createDiv("bestiary-view-filters");
      this.table = this.el.createDiv();
    }

    onload() {
      const update = debounce(() => this.onDataUpdated(), 200, true);
      const workspace = this.app.workspace as unknown as { on(name: string, f: () => void): obsidian.EventRef };
      for (const event of EVENTS) this.registerEvent(workspace.on(event, update));
    }

    onunload() {
      this.el.remove();
    }

    onDataUpdated() {
      if (!this.data) return; // the bestiary was read before the base was
      for (const key of Object.keys(NO_FILTERS) as (keyof Filters)[]) {
        if (key !== "search") this.filters[key] = String(this.config.get(key) ?? "");
      }
      const column = String(this.config.get("sortColumn") ?? "");
      this.sort = { column: column in COLUMNS ? (column as Column) : "name", descending: this.config.get("sortDescending") === true };
      this.rows = this.read();
      this.renderFilters();
      this.renderTable();
    }

    /** The creatures in the notes this base selects. */
    private read(): Row[] {
      const api = window.FantasyStatblocks;
      const rows: Row[] = [];
      const files = new Map(this.data.data.map((entry) => [entry.file.path, entry.file]));
      for (const [name, creature] of api?.getBestiary?.() ?? []) {
        const file = files.get(String(creature.path ?? ""));
        if (!file) continue;
        try {
          // With everything it gets from the creature it extends.
          const full = api!.getCreatureFromBestiary(name) ?? creature;
          const row = toRow(full, file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
          if (row) rows.push(row);
        } catch (err) {
          console.warn(`[owlbear-bestiary-bridge] skipped "${name}": ${(err as Error).message}`);
        }
      }
      return rows;
    }

    private setFilter(key: keyof Filters, value: string) {
      this.filters[key] = value;
      this.config.set(key, value || null);
      this.renderFilters();
      this.renderTable();
    }

    private renderFilters() {
      const choices = filterChoices(this.rows);
      const state = JSON.stringify([choices, { ...this.filters, search: "" }]);
      if (state === this.built) return;
      this.built = state;
      this.bar.empty();
      const add = (key: keyof Filters, all: string, options: { value: string; label: string }[]) => {
        const value = this.filters[key];
        if (!options.length && !value) return;
        const select = this.bar.createEl("select", { cls: "dropdown", attr: { "aria-label": all } });
        select.createEl("option", { text: all, attr: { value: "" } });
        for (const o of options) select.createEl("option", { value: o.value, text: o.label });
        const chosen = options.find((o) => o.value.toLowerCase() === value.toLowerCase());
        // Still in force though no creature has it any more: show it, so it can be cleared.
        if (value && !chosen) select.createEl("option", { value, text: value });
        select.value = chosen?.value ?? value;
        select.toggleClass("is-active", !!value);
        select.addEventListener("change", () => this.setFilter(key, select.value));
      };
      const same = (values: string[]) => values.map((v) => ({ value: v, label: v }));
      const crs = (word: string) => choices.cr.map(({ value, label }) => ({ value, label: `CR ${word} ${label}` }));
      add("crMin", "CR from", crs("from"));
      add("crMax", "CR to", crs("to"));
      add("type", "Any type", same(choices.type));
      add("size", "Any size", same(choices.size));
      add("role", "Any role", same(choices.role));
      add("environment", "Any environment", same(choices.environment));
      if (Object.entries(this.filters).some(([key, value]) => key !== "search" && value)) {
        const clear = this.bar.createEl("button", { text: "Clear" });
        clear.addEventListener("click", () => {
          for (const key of Object.keys(NO_FILTERS) as (keyof Filters)[]) {
            if (key === "search" || !this.filters[key]) continue;
            this.filters[key] = "";
            this.config.set(key, null);
          }
          this.renderFilters();
          this.renderTable();
        });
      }
    }

    private renderTable() {
      const el = this.table;
      el.empty();
      const shown = sortRows(filterRows(this.rows, this.filters), this.sort.column, this.sort.descending);
      const reading = !window.FantasyStatblocks?.isResolved();
      const count = shown.length === this.rows.length ? `${shown.length}` : `${shown.length} of ${this.rows.length}`;
      el.createDiv({
        cls: "bestiary-view-count",
        text: reading ? "Reading creatures…" : `${count} creature${this.rows.length === 1 ? "" : "s"}`,
      });
      if (!this.rows.length) {
        if (!reading) {
          el.createDiv({
            cls: "bestiary-view-empty",
            text: "None of the notes in this base has a named statblock in your bestiary folders (plugin settings → Statblocks).",
          });
        }
        return;
      }

      // Properties picked in the base's own menu come after ours.
      const extra = this.config.getOrder().filter((id) => id !== "file.name" && id !== "note.environment");
      const entries = new Map(this.data.data.map((entry) => [entry.file.path, entry]));
      const table = el.createDiv("bestiary-view-scroll").createEl("table");
      const head = table.createEl("thead").createEl("tr");
      for (const [column, label] of Object.entries(COLUMNS) as [Column, string][]) {
        const sorted = this.sort.column === column;
        const th = head.createEl("th", { attr: { "aria-sort": sorted ? (this.sort.descending ? "descending" : "ascending") : "none" } });
        const button = th.createEl("button", { text: label, cls: "bestiary-view-sort" });
        if (sorted) setIcon(button.createSpan(), this.sort.descending ? "chevron-down" : "chevron-up");
        button.addEventListener("click", () => {
          this.sort = { column, descending: sorted && !this.sort.descending };
          this.config.set("sortColumn", column);
          this.config.set("sortDescending", this.sort.descending);
          this.renderTable();
        });
      }
      for (const id of extra) head.createEl("th", { text: this.config.getDisplayName(id) });

      const body = table.createEl("tbody");
      for (const row of shown) {
        const tr = body.createEl("tr");
        for (const column of Object.keys(COLUMNS) as Column[]) {
          const td = tr.createEl("td");
          if (column === "name") td.createEl("a", { text: row.name, href: "#" });
          else if (column === "environment") td.setText(row.environment.join(", "));
          else td.setText(row[column]);
        }
        for (const id of extra) this.renderProperty(tr.createEl("td"), entries.get(row.path), id);
        tr.addEventListener("click", (event) => this.open(event, row));
        tr.addEventListener("auxclick", (event) => {
          if (event.button === 1) this.open(event, row);
        });
      }
    }

    private renderProperty(td: HTMLElement, entry: obsidian.BasesEntry | undefined, id: BasesPropertyId) {
      const value = entry?.getValue(id);
      if (value && !(value instanceof obsidian.NullValue)) value.renderTo(td, this.app.renderContext);
    }

    private open(event: MouseEvent, row: Row) {
      // A link in one of the base's own properties goes where it says.
      const link = (event.target as HTMLElement).closest("a");
      if (link && !link.closest("td:first-child")) return;
      event.preventDefault();
      const pane = Keymap.isModEvent(event);
      if (pane) void this.app.workspace.openLinkText(row.path, "", pane);
      else void plugin.showCreature(row.name, true);
    }
  };
