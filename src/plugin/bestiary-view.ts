// "Bestiary" view for Bases. The base's own filters choose the notes; what's shown, sorted and filtered
// comes from their statblocks, which Bases itself can't read.

import * as obsidian from "obsidian";
import { Keymap, debounce, setIcon, type BasesPropertyId, type BasesView, type QueryController } from "obsidian";
import type OwlbearBestiaryBridge from "./main";
import {
  COLUMNS,
  LISTS,
  NO_FILTERS,
  filterChoices,
  filterRows,
  isPicked,
  sortRows,
  toRow,
  type Column,
  type Filters,
  type ListFilter,
  type Row,
} from "../shared/bestiary-view";

const VIEW = "owlbear-bestiary";
const SAVED = ["crMin", "crMax", ...LISTS] as const;
const PLURALS: Record<ListFilter, string> = { type: "types", size: "sizes", role: "roles", environment: "environments" };
const EVENTS = ["resolved", "updated"].map((e) => `fantasy-statblocks:bestiary:${e}`);

export function registerBestiaryView(plugin: OwlbearBestiaryBridge) {
  if (typeof plugin.registerBasesView !== "function") return; // Obsidian before 1.10
  plugin.registerHoverLinkSource(VIEW, { display: "Bestiary view", defaultMod: false });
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
    hoverPopover: obsidian.HoverPopover | null = null;
    private el: HTMLElement;
    private bar: HTMLElement;
    private table: HTMLElement;
    private rows: Row[] = [];
    private filters: Filters = { ...NO_FILTERS };
    private sort: { column: Column; descending: boolean } = { column: "name", descending: false };
    /** The choices the filters were built with, to leave them alone (and open) when nothing changed. */
    private built = "";
    /** Bring each filter up to date with what's picked. */
    private refreshers: (() => void)[] = [];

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
      const elsewhere = (event: Event) => {
        if (!(event.target as HTMLElement).closest?.(".bestiary-view-pick")) this.closeLists();
      };
      const doc = this.el.ownerDocument; // may be a pop-out window's
      doc.addEventListener("pointerdown", elsewhere);
      this.register(() => doc.removeEventListener("pointerdown", elsewhere));
      for (const event of EVENTS) this.registerEvent(workspace.on(event, update));
    }

    onunload() {
      this.el.remove();
    }

    onDataUpdated() {
      if (!this.data) return; // the bestiary was read before the base was
      for (const key of ["crMin", "crMax"] as const) this.filters[key] = String(this.config.get(key) ?? "");
      // (One value on its own is from before more than one could be picked.)
      for (const key of LISTS) this.filters[key] = [this.config.get(key) ?? []].flat().map(String);
      const column = String(this.config.get("sortColumn") ?? "");
      this.sort = { column: column in COLUMNS ? (column as Column) : "name", descending: this.config.get("sortDescending") === true };
      // Not while the bestiary is being read (Obsidian starting): this runs again when it's done.
      if (window.FantasyStatblocks?.isResolved()) this.rows = this.read();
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

    /** Keep a filter in the base, and show what it leaves. */
    private changed(key: keyof Filters) {
      const value = this.filters[key];
      this.config.set(key, value.length ? value : null);
      this.refresh();
      this.renderTable();
    }

    private renderFilters() {
      const choices = filterChoices(this.rows);
      // Still in force though no creature has it any more: listed, so it can be cleared.
      for (const key of LISTS) choices[key].push(...this.filters[key].filter((v) => !isPicked(choices[key], v)));
      for (const value of [this.filters.crMin, this.filters.crMax]) {
        if (value && !choices.cr.some((c) => c.value === value)) choices.cr.push({ value, label: value });
      }
      const state = JSON.stringify(choices);
      if (state !== this.built) {
        this.built = state;
        this.bar.empty();
        this.refreshers = [];
        if (choices.cr.length) {
          this.addLimit("crMin", "CR from", choices.cr);
          this.addLimit("crMax", "CR to", choices.cr);
        }
        for (const key of LISTS) if (choices[key].length) this.addList(key, choices[key]);
        const clear = this.bar.createEl("button", { text: "Clear" });
        clear.addEventListener("click", () => {
          this.filters = { ...NO_FILTERS, search: this.filters.search };
          for (const key of SAVED) this.config.set(key, null);
          this.refresh();
          this.renderTable();
        });
        this.refreshers.push(() => clear.toggleClass("is-hidden", !SAVED.some((key) => this.filters[key].length)));
      }
      this.refresh();
    }

    private refresh() {
      for (const refresh of this.refreshers) refresh();
    }

    private addLimit(key: "crMin" | "crMax", label: string, options: { value: string; label: string }[]) {
      const select = this.bar.createEl("select", { cls: "dropdown", attr: { "aria-label": label } });
      select.createEl("option", { text: label, attr: { value: "" } });
      for (const o of options) select.createEl("option", { text: `${label} ${o.label}`, attr: { value: o.value } });
      select.addEventListener("change", () => {
        this.filters[key] = select.value;
        this.changed(key);
      });
      this.refreshers.push(() => {
        select.value = this.filters[key];
        select.toggleClass("is-active", !!this.filters[key]);
      });
    }

    /** A button that opens a list to tick; it stays open until you click elsewhere. */
    private addList(key: ListFilter, options: string[]) {
      const wrap = this.bar.createDiv("bestiary-view-pick");
      const button = wrap.createEl("button");
      const panel = wrap.createDiv({ cls: "bestiary-view-options is-hidden" });
      const boxes = options.map((option) => {
        const label = panel.createEl("label");
        const box = label.createEl("input", { type: "checkbox" });
        label.createSpan({ text: option });
        box.addEventListener("change", () => {
          const others = this.filters[key].filter((v) => !isPicked([option], v));
          this.filters[key] = box.checked ? [...others, option] : others;
          this.changed(key);
        });
        return { box, option };
      });
      button.addEventListener("click", () => {
        const opening = panel.hasClass("is-hidden");
        this.closeLists();
        if (!opening) return;
        panel.removeClass("is-hidden");
        button.setAttribute("aria-expanded", "true");
        // Near the right edge, open to the left.
        panel.toggleClass("is-left", panel.getBoundingClientRect().right > this.el.getBoundingClientRect().right);
      });
      wrap.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || panel.hasClass("is-hidden")) return;
        event.stopPropagation();
        this.closeLists();
        button.focus();
      });
      this.refreshers.push(() => {
        const picked = this.filters[key];
        button.setText(picked.length > 2 ? `${picked.length} ${PLURALS[key]}` : picked.join(" or ") || `Any ${key}`);
        // Also the tooltip, for what doesn't fit on the button.
        button.setAttribute("aria-label", [`Filter by ${key}`, picked.join(", ")].filter(Boolean).join(": "));
        button.toggleClass("is-active", picked.length > 0);
        for (const { box, option } of boxes) box.checked = isPicked(picked, option);
      });
    }

    private closeLists() {
      this.bar.querySelectorAll(".bestiary-view-options").forEach((panel) => {
        panel.classList.add("is-hidden");
        panel.classList.remove("is-left");
      });
      this.bar.querySelectorAll("[aria-expanded]").forEach((button) => button.removeAttribute("aria-expanded"));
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
          if (column === "name") {
            const cell = td.createDiv("bestiary-view-name");
            cell.createEl("a", { text: row.name, href: "#" });
            this.addNoteButton(cell, row);
          }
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

    /** Opens the note in a new tab, so the list stays; hovering previews it. */
    private addNoteButton(cell: HTMLElement, row: Row) {
      const button = cell.createEl("button", { cls: "clickable-icon", attr: { "aria-label": `Open note: ${row.name}` } });
      setIcon(button, "file-text");
      button.addEventListener("click", (event) => {
        event.stopPropagation(); // the row shows the creature
        void this.app.workspace.openLinkText(row.path, "", "tab");
      });
      button.addEventListener("mouseover", (event) =>
        this.app.workspace.trigger("hover-link", {
          event,
          source: VIEW,
          hoverParent: this,
          targetEl: button,
          linktext: row.path,
          sourcePath: "",
        }),
      );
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
