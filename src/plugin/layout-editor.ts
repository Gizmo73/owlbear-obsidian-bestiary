// The layout editor: a statblock you click on to pick, move, add and remove what's in a layout.
// Nothing outside it changes until Save, which only stores what was changed here.

import { Component, FuzzySuggestModal, ItemView, Modal, Notice, Setting, debounce, setIcon, type Menu, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { creatures, drawStatblock, newBlock, saveLayout, styleDefaults } from "#statblocks/editing";
import type { StatblockLayout } from "#statblocks";
import type OwlbearBestiaryBridge from "./main";
import { describeError } from "./layout-checks";
import { OPTION_KEYS, nameProblem, renderLayoutOptions, renderOptions, type LayoutOptions, type OptionsHost } from "./layout-options";
import { renderStyle } from "./layout-style";
import { guardLoops, mistaken, scripts } from "../shared/layout-scripts";
import { STYLE_GROUPS, setStyle, variables, type Css, type Mode } from "../shared/layout-style";
import { isBlank } from "../shared/creature";
import {
  FIELDS,
  History,
  blockName,
  canMove,
  fieldName,
  fieldType,
  find,
  fullest,
  giveIds,
  insert,
  isContainer,
  move,
  remove,
  step,
  typeName,
  withSamples,
  type Block,
  type Step,
  type Target,
} from "../shared/layout-tree";

const VIEW = "owlbear-layout-editor";
const newId = () => newBlock("group").id;

/** Unsaved changes of editors that were closed, by layout ID; kept until Obsidian closes. */
const drafts = new Map<string, State>();

/** What the editor changes, and undo goes through. */
interface State {
  blocks: Block[];
  css: Css;
  options: LayoutOptions;
}
const nothing = (): State => ({ blocks: [], css: {}, options: { name: "" } });

export function registerLayoutEditor(plugin: OwlbearBestiaryBridge) {
  plugin.registerView(VIEW, (leaf) => new LayoutEditorView(leaf, plugin));
  plugin.addCommand({
    id: "edit-layout",
    name: "Edit the default statblock layout",
    checkCallback: (checking) => {
      if (!plugin.statblocks) return false;
      if (!checking) void openLayoutEditor(plugin, plugin.statblocks.manager.getDefaultLayout().id);
      return true;
    },
  });
}

export async function openLayoutEditor(plugin: OwlbearBestiaryBridge, id: string) {
  const { workspace } = plugin.app;
  const open = workspace.getLeavesOfType(VIEW).find((l) => l.getViewState().state?.layout === id);
  const leaf = open ?? workspace.getLeaf("tab");
  if (!open) await leaf.setViewState({ type: VIEW, active: true, state: { layout: id } });
  await workspace.revealLeaf(leaf);
}

const STEPS: [Step, string, string, string][] = [
  ["up", "arrow-up", "Move up", "ArrowUp"],
  ["down", "arrow-down", "Move down", "ArrowDown"],
  ["in", "indent-increase", "Move into the group next to it", "ArrowRight"],
  ["out", "indent-decrease", "Move out of its group", "ArrowLeft"],
];

class LayoutEditorView extends ItemView {
  private id = "";
  private blocks: Block[] = [];
  private css: Css = {};
  private options: LayoutOptions = nothing().options;
  private history = new History<State>(nothing());
  /** The state as saved, to tell whether there's anything to save. */
  private saved = JSON.stringify(nothing());
  private tab: "style" | "element" = "style";
  /** Colours are set (and shown) for light mode, dark mode or both. */
  private mode: Mode = "none";
  /** Groups that are open in the Colours tab. */
  private openGroups = new Set(["Main"]);
  private clickedGroup: string | null = null;
  private updateStyle: (() => void) | null = null;
  /** Parts of the panel that were folded open or shut. */
  private folds = new Map<string, boolean>();
  private codeBoxes: EditorView[] = [];
  /** What went wrong in scripts, by block, when it was drawn last. */
  private failures = new Map<string, string>();
  /** For scripts, which aren't run at every key. */
  private drawSoon = debounce(() => void (this.canvasEl.isConnected && this.draw()), 500, true);
  private selected: string | null = null;
  private creature: Record<string, unknown> = {};
  /** The user picked the creature, so it isn't swapped for a fuller one. */
  private chosen = false;
  private samples = true;
  private preview = false;
  private saving = false;

  private barEl!: HTMLElement;
  private trailEl!: HTMLElement;
  private stageEl!: HTMLElement;
  /** Holds the statblock; what's floating over it is beside it, in the stage. */
  private canvasEl!: HTMLElement;
  private toolsEl!: HTMLElement;
  private lineEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private drawn: Component | null = null;
  private drawing = 0;
  private stopDrag: (() => void) | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: OwlbearBestiaryBridge) {
    super(leaf);
  }

  getViewType() {
    return VIEW;
  }
  getIcon() {
    return "layout-template";
  }
  getDisplayText() {
    return this.layout ? `Layout: ${this.layout.name}` : "Layout editor";
  }
  getState() {
    return { layout: this.id };
  }

  private get statblocks() {
    return this.plugin.statblocks!;
  }
  private get layout() {
    return this.plugin?.statblocks?.manager.getLayout(this.id) ?? null; // (no plugin yet while it's constructed)
  }
  private get dirty() {
    return JSON.stringify(this.state) !== this.saved;
  }
  private get state(): State {
    return { blocks: this.blocks, css: this.css, options: this.options };
  }
  private set state({ blocks, css, options }: State) {
    this.blocks = blocks;
    this.css = css;
    this.options = options;
  }

  async setState(state: { layout?: string }, result: ViewStateResult) {
    await super.setState(state, result);
    this.start(state?.layout ?? "");
  }

  async onOpen() {
    const el = this.contentEl;
    el.empty();
    el.addClass("layout-editor");
    const main = el.createDiv("layout-editor-main");
    this.barEl = main.createDiv("layout-editor-bar");
    this.trailEl = main.createDiv("layout-editor-trail");
    this.stageEl = main.createDiv({ cls: "layout-editor-stage", attr: { tabindex: "0" } });
    this.canvasEl = this.stageEl.createDiv("layout-editor-canvas");
    this.toolsEl = this.stageEl.createDiv("layout-editor-tools");
    this.lineEl = this.stageEl.createDiv("layout-editor-line is-hidden");
    this.panelEl = el.createDiv("layout-editor-panel");

    // Links, buttons and dice in the statblock don't do anything here: a click picks.
    this.canvasEl.addEventListener(
      "click",
      (event) => {
        if (this.preview) return;
        event.preventDefault();
        event.stopPropagation();
        const id = this.blockAt(event.target)?.dataset.block ?? null;
        const type = find(this.blocks, id)?.block.type;
        const heading = !!(event.target as HTMLElement).closest(".section-header");
        this.select(id, STYLE_GROUPS.find((g) => (heading ? g.name === "Section headings" : type && g.types.includes(type)))?.name);
      },
      true,
    );
    this.canvasEl.addEventListener("mouseover", (event) => this.mark("is-hovered", this.preview ? null : this.blockAt(event.target)));
    this.canvasEl.addEventListener("mouseleave", () => this.mark("is-hovered", null));
    this.canvasEl.addEventListener("pointerdown", (event) => {
      const at = this.blockAt(event.target);
      if (at && this.selected && at.closest(`[data-block="${CSS.escape(this.selected)}"]`)) this.beginDrag(event);
    });
    el.addEventListener("keydown", (event) => this.onKey(event));
    const resized = new ResizeObserver(() => this.placeTools());
    resized.observe(this.canvasEl);
    this.register(() => resized.disconnect());
    const events = this.app.workspace as unknown as { on(name: string, f: (id: string) => void): import("obsidian").EventRef };
    this.registerEvent(
      events.on("fantasy-statblocks:layout-changed", (id) => {
        if (id !== this.id || this.saving) return;
        // Changed somewhere else: follow it, unless there are changes here.
        if (!this.dirty) this.start(id);
        else void this.draw();
      }),
    );
    // Creatures come in while Obsidian starts, and change when their notes do.
    const follow = debounce(() => {
      if (!this.layout) return;
      const before = JSON.stringify(this.creature);
      const now = isBlank(this.creature.name) ? null : creatures().find((c) => c.name === this.creature.name);
      if (now) this.creature = now;
      else if (!this.chosen && creatures().length) this.pickCreature();
      if (JSON.stringify(this.creature) === before) return;
      this.renderBar();
      if (!this.panelEl.contains(this.panelEl.ownerDocument.activeElement)) this.renderPanel(); // what scripts give
      void this.draw();
    }, 500);
    for (const event of ["resolved", "updated"]) this.registerEvent(events.on(`fantasy-statblocks:bestiary:${event}`, follow));
  }

  /** The view's ⋮ menu. */
  onPaneMenu(menu: Menu, source: string) {
    super.onPaneMenu(menu, source);
    if (source !== "more-options" || !this.layout) return;
    const add = (title: string, icon: string, enabled: boolean, click: () => void) =>
      menu.addItem((i) => i.setTitle(title).setIcon(icon).setDisabled(!enabled).onClick(click));
    add("Save layout", "save", this.dirty, () => void this.save());
    add("Discard unsaved changes", "rotate-ccw", this.dirty, () => {
      this.state = JSON.parse(this.saved) as State;
      this.changed(); // so Undo brings them back
    });
    add("Show another creature", "search", true, () => this.chooseCreature());
    menu.addSeparator();
    for (const layout of this.statblocks.manager.getAllLayouts()) {
      if (layout.id !== this.id) add(`Edit "${layout.name}"`, "layout-template", true, () => void openLayoutEditor(this.plugin, layout.id));
    }
  }

  async onClose() {
    this.stopDrag?.();
    this.closeCode();
    if (!this.layout || !this.dirty) return;
    drafts.set(this.id, this.state);
    new Notice(`Your changes to "${this.layout.name}" aren't saved. Open its editor again to carry on; they're lost when Obsidian closes.`, 10000);
  }

  private start(id: string) {
    this.id = id;
    const layout = this.layout;
    this.showTitle();
    if (!layout) {
      this.canvasEl.empty();
      this.canvasEl.createEl("p", { text: "This layout is no longer there." });
      return;
    }
    this.blocks = structuredClone(layout.blocks);
    giveIds(this.blocks, newId);
    this.css = structuredClone(layout.cssProperties ?? {});
    this.options = structuredClone(Object.fromEntries(OPTION_KEYS.filter((k) => layout[k] !== undefined).map((k) => [k, layout[k]])) as unknown as LayoutOptions);
    this.saved = JSON.stringify(this.state);
    this.history = new History(this.state);
    const draft = drafts.get(id);
    if (draft) {
      drafts.delete(id);
      this.state = draft;
      this.history.push(this.state);
      new Notice("Your unsaved changes are back. Undo returns to the saved layout.");
    }
    if (!find(this.blocks, this.selected)) this.selected = null;
    if (isBlank(this.creature.name)) this.pickCreature();
    void this.render();
  }

  /** The tab's title has the layout's name. */
  private showTitle() {
    (this.leaf as unknown as { updateHeader?(): void }).updateHeader?.();
  }

  // ------------------------------------------------------------ creature

  private fields() {
    return this.statblocks.manager.getFields({ ...this.layout!, blocks: this.blocks });
  }

  private pickCreature(name?: string) {
    const all = creatures();
    this.creature = (name ? all.find((c) => String(c.name) === name) : fullest(all, this.fields().keys())) ?? {};
  }

  private chooseCreature() {
    new CreatureModal(this.app, (name) => {
      this.chosen = true;
      this.pickCreature(name);
      this.renderBar();
      this.renderPanel(); // what scripts give
      void this.draw();
    }).open();
  }

  // ------------------------------------------------------------ drawing

  private async render() {
    this.renderBar();
    this.renderTrail();
    this.renderPanel();
    await this.draw();
  }

  /** Draws the statblock out of sight and swaps it in when it's ready, so it doesn't flicker or scroll. */
  private async draw() {
    const layout = this.layout;
    if (!layout) return;
    const turn = ++this.drawing;
    const { creature, sampled } = this.samples && !this.preview ? withSamples(this.creature, this.fields()) : { creature: this.creature, sampled: new Set<string>() };
    // A block is made up if everything it shows is.
    const isSample = (b: Block) => !b.nested && !!b.properties?.length && b.properties.every((p) => sampled.has(p));
    const holder = this.canvasEl.createDiv("layout-editor-statblock is-loading");
    const monster: Record<string, unknown> = { ...creature, name: isBlank(creature.name) ? "Creature name" : creature.name };
    if (!this.preview) Object.assign(monster, { columns: 1, forceColumns: true });
    const { blocks, options } = structuredClone(this.state);
    for (const script of scripts(blocks)) script.set(guardLoops(script.code));
    for (const rule of options.diceParsing ?? []) rule.parser = guardLoops(rule.parser ?? "");
    const failures = new Map<string, string>();
    const next = drawStatblock(
      this.statblocks,
      holder,
      monster,
      // (The name as saved, which its colours go by.)
      { id: layout.id, cssProperties: layout.cssProperties, ...options, name: layout.name, blocks },
      this.preview
        ? undefined
        : { describe: (b) => this.describe(b), isSample, creature: structuredClone(this.creature), failed: (b, err) => failures.set(b.id, describeError(err)) },
    );
    this.addChild(next);
    const until = Date.now() + 3000;
    while (turn === this.drawing && !holder.querySelector(".column, .statblock-problem") && Date.now() < until) {
      await new Promise((r) => window.setTimeout(r, 16));
    }
    if (turn !== this.drawing) {
      // Overtaken by a newer one.
      this.removeChild(next);
      holder.remove();
      return;
    }
    this.applyStyle(holder);
    if (this.drawn) this.removeChild(this.drawn);
    this.drawn = next;
    for (const old of Array.from(this.canvasEl.children)) if (old !== holder) old.remove();
    holder.removeClass("is-loading");
    this.canvasEl.toggleClass("is-editing", !this.preview);
    this.canvasEl.toggleClass("hides-empty", !this.samples);
    this.failures = failures;
    for (const [id, text] of failures) {
      const el = this.elementOf(id);
      el?.addClass("has-mistake");
      el?.createDiv({ cls: "statblock-edit-mistake", text: `Script: ${text}` });
    }
    this.showSelection();
  }

  private describe(b: Block): string {
    if (isContainer(b)) return `Empty ${typeName(b).toLowerCase()}`;
    return `${blockName(b)} (nothing to show)`;
  }

  private renderBar() {
    const bar = this.barEl;
    bar.empty();
    const button = (icon: string, label: string, enabled: boolean, click: () => void) => {
      const b = bar.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
      setIcon(b, icon);
      b.disabled = !enabled;
      b.addEventListener("click", click);
    };
    button("settings", "Back to the layout settings", true, () => this.plugin.openLayoutSettings());
    button("undo-2", "Undo", this.history.canUndo, () => this.undo());
    button("redo-2", "Redo", this.history.canRedo, () => this.redo());

    const creature = bar.createEl("button", { cls: "layout-editor-creature", attr: { "aria-label": "Show another creature" } });
    creature.createSpan({ text: isBlank(this.creature.name) ? "Choose a creature" : String(this.creature.name) });
    setIcon(creature.createSpan(), "chevrons-up-down");
    creature.addEventListener("click", () => this.chooseCreature());
    const toggle = (text: string, on: boolean, change: (on: boolean) => void) => {
      const label = bar.createEl("label", { cls: "layout-editor-toggle" });
      const box = label.createEl("input", { type: "checkbox" });
      box.checked = on;
      label.appendText(text);
      box.addEventListener("change", () => change(box.checked));
    };
    toggle("Show all fields", this.samples, (on) => {
      this.samples = on;
      void this.draw();
    });
    toggle("Preview real columns", this.preview, (on) => {
      this.preview = on;
      this.select(null);
      void this.draw();
    });

    bar.createDiv("layout-editor-gap");
    if (this.dirty) bar.createSpan({ cls: "layout-editor-unsaved", text: "Not saved" });
    const save = bar.createEl("button", { text: "Save", cls: "mod-cta" });
    save.disabled = !this.dirty;
    save.addEventListener("click", () => void this.save());
  }

  private async save() {
    const state = structuredClone(this.state);
    const problem = nameProblem(state.options.name, this.id, this.statblocks.manager.getAllLayouts());
    if (problem) {
      new Notice(`Not saved yet: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`, 10000);
      this.tab = "element";
      this.select(null);
      return;
    }
    // Only what was changed: the rest may have been changed elsewhere.
    const before = JSON.parse(this.saved) as State;
    const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
    const changes: Partial<StatblockLayout> = { blocks: state.blocks };
    if (differs(state.css, before.css)) changes.cssProperties = Object.keys(state.css).length ? state.css : undefined;
    for (const key of OPTION_KEYS) if (differs(state.options[key], before.options[key])) Object.assign(changes, { [key]: state.options[key] });
    let ok = false;
    this.saving = true;
    try {
      ok = await saveLayout(this.statblocks, this.id, changes);
      if (!ok) new Notice("This layout was deleted, so it can't be saved. Restore it from Layout Backups first.", 10000);
    } catch (err) {
      console.error(err);
      new Notice(`The layout could not be saved: ${(err as Error).message}`, 10000);
    }
    this.saving = false;
    if (ok) {
      this.saved = JSON.stringify(state);
      const wrong = mistaken(state.blocks);
      new Notice(wrong.length ? `Layout saved, but there's a mistake in a script of: ${wrong.join(", ")}.` : "Layout saved.", wrong.length ? 10000 : undefined);
      this.showTitle();
    }
    this.renderBar();
  }

  // ------------------------------------------------------------ picking

  private blockAt(target: EventTarget | null): HTMLElement | null {
    return (target as HTMLElement | null)?.closest?.<HTMLElement>("[data-block]") ?? null;
  }
  private elementOf(id: string | null): HTMLElement | null {
    return id === null ? null : this.canvasEl.querySelector<HTMLElement>(`.layout-editor-statblock:not(.is-loading) [data-block="${CSS.escape(id)}"]`);
  }
  private mark(cls: string, el: HTMLElement | null) {
    this.canvasEl.querySelectorAll(`.${cls}`).forEach((e) => e !== el && e.classList.remove(cls));
    el?.classList.add(cls);
  }

  /** `group`: of colours, to bring into view. */
  private select(id: string | null, group?: string) {
    this.selected = id;
    if (group && this.tab === "style" && !this.openGroups.has(group)) {
      // In place of the one opened by the click before.
      if (this.clickedGroup) this.openGroups.delete(this.clickedGroup);
      this.openGroups.add(group);
      this.clickedGroup = group;
    }
    this.renderTrail();
    this.renderPanel();
    if (group) this.panelEl.querySelector(`[data-group="${group}"]`)?.scrollIntoView({ block: "nearest" });
    this.showSelection();
  }

  private showSelection() {
    this.mark("is-selected", this.elementOf(this.selected));
    this.renderTools();
  }

  /** "Statblock › Defences › AC", to pick what's around the selected block. */
  private renderTrail() {
    this.trailEl.empty();
    const place = find(this.blocks, this.selected);
    const add = (text: string, id: string | null, current: boolean) => {
      const b = this.trailEl.createEl("button", { text, cls: "layout-editor-crumb" });
      b.toggleClass("is-current", current);
      b.addEventListener("click", () => this.select(id));
    };
    add("Statblock", null, !place);
    for (const b of place ? [...place.parents, place.block] : []) {
      this.trailEl.createSpan({ text: "›" });
      add(blockName(b), b.id, b === place!.block);
    }
  }

  // ------------------------------------------------------------ changing

  /**
   * Something in `blocks` or `options` changed. `merge`: undone together with the changes just before with
   * the same one. `typing`: in a script, so it's drawn once that stops.
   */
  private changed(merge: string | null = null, typing = false) {
    this.history.push(this.state, merge);
    if (!find(this.blocks, this.selected)) this.selected = null;
    this.renderBar();
    this.renderTrail();
    // Typing in the panel: leave the box being typed in alone.
    if (merge === null) this.renderPanel();
    if (typing) this.drawSoon();
    else void this.draw();
  }
  private undo() {
    this.state = this.history.undo();
    this.changed();
  }
  private redo() {
    this.state = this.history.redo();
    this.changed();
  }
  /** Colours, fonts or spacing: shown on the statblock as it is. */
  private changeStyle(key: string, value: string | null, merge: boolean) {
    setStyle(this.css, key, value, this.mode);
    this.history.push(this.state, merge ? `style ${this.mode} ${key}` : null);
    this.renderBar();
    this.updateStyle?.();
    this.applyStyle(this.canvasEl);
  }

  /** On the element itself, so it wins from the layout as saved. */
  private applyStyle(within: HTMLElement) {
    const el = within.querySelector<HTMLElement>(".layout-editor-statblock:not(.is-loading) .statblock") ?? within.querySelector<HTMLElement>(".statblock");
    if (!el) return;
    for (const name of Array.from(el.style)) if (name.startsWith("--statblock-")) el.style.removeProperty(name);
    const mode = this.mode !== "none" ? this.mode : document.body.hasClass("theme-dark") ? "obsidian" : "moonstone";
    // Without any of its own the layout has the usual ones, also if it's saved with others.
    const values = Object.keys(this.css).length ? variables(this.css, mode, styleDefaults) : !Object.keys((JSON.parse(this.saved) as State).css).length ? [] : variables({ [mode]: {} }, mode, styleDefaults);
    for (const [name, value] of values) el.style.setProperty(name, value);
  }

  private moveBlock(id: string, target: Target | null) {
    if (target && move(this.blocks, id, target)) this.changed();
  }
  private deleteBlock(id: string) {
    const place = find(this.blocks, id);
    if (!place || !remove(this.blocks, id)) return;
    // On to what took its place.
    this.selected = (place.list[place.index] ?? place.list[place.index - 1] ?? place.parents.at(-1))?.id ?? null;
    this.changed();
  }
  private addAt(target: Target) {
    new AddModal(this.plugin, new Set(this.fields().keys()), this.creature, (block) => {
      if (!insert(this.blocks, block, target)) return;
      this.selected = block.id;
      this.changed();
    }).open();
  }

  private onKey(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    const typing = (event.target as HTMLElement).closest("input, textarea, select, .cm-editor");
    if (typing && !(mod && key === "s")) return;
    const id = this.selected;
    const way = STEPS.find(([, , , k]) => k === event.key)?.[0];
    if (mod && key === "z") event.shiftKey ? this.redo() : this.undo();
    else if (mod && key === "y") this.redo();
    else if (mod && key === "s") void (this.dirty && this.save());
    else if (key === "escape" && id && !this.stopDrag) this.select(null);
    else if (id && !this.preview && (key === "delete" || key === "backspace")) this.deleteBlock(id);
    else if (id && !this.preview && event.altKey && way) this.moveBlock(id, step(this.blocks, id, way));
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  // ------------------------------------------------------------ on the statblock: grip and +

  private renderTools() {
    const tools = this.toolsEl;
    tools.empty();
    if (this.preview) return;
    const place = find(this.blocks, this.selected);
    const plus = (cls: string, label: string, target: Target) => {
      const b = tools.createEl("button", { cls: `layout-editor-add ${cls}`, attr: { "aria-label": label } });
      setIcon(b, "plus");
      b.addEventListener("click", () => this.addAt(target));
    };
    if (!place) {
      plus("is-last", "Add to the end", { parent: null, index: this.blocks.length });
    } else {
      const { block, parents, index, fixed } = place;
      const parent = parents.at(-1)?.id ?? null;
      if (!fixed) {
        const grip = tools.createDiv({ cls: "layout-editor-grip", attr: { "aria-label": "Drag to move" } });
        setIcon(grip, "grip-vertical");
        grip.addEventListener("pointerdown", (event) => this.beginDrag(event));
        plus("is-before", "Add before", { parent, index });
        plus("is-after", "Add after", { parent, index: index + 1 });
      }
      if (isContainer(block) && !block.nested?.length) plus("is-inside", "Add inside", { parent: block.id, index: 0 });
    }
    this.placeTools();
  }

  private placeTools() {
    const box = this.box(this.elementOf(this.selected) ?? this.canvasEl);
    Object.assign(this.toolsEl.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    this.toolsEl.toggleClass("is-sideways", this.isInRow(this.selected));
    // Selected, but not on the statblock (hidden because it's empty).
    this.toolsEl.toggleClass("is-hidden", this.selected !== null && !box.width);
  }

  private isInRow(id: string | null) {
    return find(this.blocks, id)?.parents.at(-1)?.type === "inline";
  }

  /** Where an element is in the stage, scrolled or not. */
  private box(el: Element) {
    const r = el.getBoundingClientRect();
    const stage = this.stageEl.getBoundingClientRect();
    return { left: r.left - stage.left + this.stageEl.scrollLeft, top: r.top - stage.top + this.stageEl.scrollTop, width: r.width, height: r.height };
  }

  // ------------------------------------------------------------ dragging

  private beginDrag(down: PointerEvent) {
    const id = this.selected;
    if (id === null || down.button !== 0 || this.preview || find(this.blocks, id)?.fixed) return;
    const doc = this.stageEl.ownerDocument;
    let target: Target | null = null;
    let started = false;
    let last = down;
    let scroller = 0;

    const update = () => {
      target = this.dropTarget(last.clientX, last.clientY, id);
      this.showLine(target);
    };
    const onMove = (event: PointerEvent) => {
      last = event;
      if (!started) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < 5) return;
        started = true;
        this.stageEl.addClass("is-dragging");
        this.elementOf(id)?.classList.add("is-dragged");
        // Near the top or bottom, scroll.
        scroller = window.setInterval(() => {
          const r = this.stageEl.getBoundingClientRect();
          const by = last.clientY < r.top + 40 ? -12 : last.clientY > r.bottom - 40 ? 12 : 0;
          if (!by) return;
          this.stageEl.scrollTop += by;
          update();
        }, 30);
      }
      event.preventDefault();
      update();
    };
    const stop = () => {
      doc.removeEventListener("pointermove", onMove);
      doc.removeEventListener("pointerup", onUp);
      doc.removeEventListener("pointercancel", stop);
      doc.removeEventListener("keydown", onEscape, true);
      window.clearInterval(scroller);
      this.stageEl.removeClass("is-dragging");
      this.elementOf(id)?.classList.remove("is-dragged");
      this.showLine(null);
      this.stopDrag = null;
    };
    const onUp = () => {
      stop();
      if (!started) return;
      // The click that ends a drag isn't one that picks.
      const swallow = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      this.stageEl.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => this.stageEl.removeEventListener("click", swallow, true), 0);
      this.moveBlock(id, target);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      stop();
    };
    this.stopDrag = stop;
    doc.addEventListener("pointermove", onMove);
    doc.addEventListener("pointerup", onUp);
    doc.addEventListener("pointercancel", stop);
    doc.addEventListener("keydown", onEscape, true);
    down.preventDefault(); // no text selection
    this.stageEl.focus({ preventScroll: true });
  }

  /** Where a block dropped at this point would go. */
  private dropTarget(x: number, y: number, dragged: string): Target | null {
    const shown = (b: Block) => {
      const r = b.id === dragged ? null : this.elementOf(b.id)?.getBoundingClientRect();
      return r && (r.width || r.height) ? r : null;
    };
    const within = (r: DOMRect) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    const EDGE = 3;

    const search = (list: Block[], parent: string | null, sideways: boolean): Target => {
      let nearest = { distance: Infinity, target: { parent, index: list.length } };
      for (const [index, block] of list.entries()) {
        const r = shown(block);
        if (!r) continue;
        if (within(r)) {
          // The very edge of a group is beside it, the rest is in it.
          const [from, to, at] = sideways ? [r.left, r.right, x] : [r.top, r.bottom, y];
          const edge = Math.min(EDGE, (to - from) / 4);
          const inner = at - from > edge && to - at > edge ? this.lists(block, y) : null;
          if (inner) return search(inner.list, inner.parent, inner.sideways);
        }
        const dx = Math.max(r.left - x, x - r.right, 0);
        const dy = Math.max(r.top - y, y - r.bottom, 0);
        const distance = Math.hypot(dx, dy);
        if (distance >= nearest.distance) continue;
        const after = sideways ? x > (r.left + r.right) / 2 : y > (r.top + r.bottom) / 2;
        nearest = { distance, target: { parent, index: index + (after ? 1 : 0) } };
      }
      return nearest.target;
    };
    const target = search(this.blocks, null, false);
    return canMove(this.blocks, dragged, target) ? target : null;
  }

  /** The list a block holds, if things can be dropped in it. */
  private lists(block: Block, y: number): { list: Block[]; parent: string; sideways: boolean } | null {
    if (isContainer(block)) return { list: block.nested ?? [], parent: block.id, sideways: block.type === "inline" };
    if (block.type !== "collapse" && block.type !== "ifelse") return null;
    const groups = block.type === "collapse" ? (block.nested ?? []) : (block.conditions ?? []).flatMap((c) => c.nested);
    for (const group of groups) {
      const r = this.elementOf(group.id)?.getBoundingClientRect();
      if (r && y >= r.top && y <= r.bottom && isContainer(group)) return this.lists(group, y);
    }
    return null;
  }

  private showLine(target: Target | null) {
    const line = this.lineEl;
    line.toggleClass("is-hidden", !target);
    if (!target) return;
    const place = find(this.blocks, target.parent);
    const list = place ? (place.block.nested ?? []) : this.blocks;
    const visible = (b: Block | undefined) => {
      const el = b && this.elementOf(b.id);
      const box = el && this.box(el);
      return box && (box.width || box.height) ? box : null;
    };
    const sideways = place?.block.type === "inline";
    const after = list.slice(0, target.index).reverse().map(visible).find(Boolean);
    const before = list.slice(target.index).map(visible).find(Boolean);
    const around = visible(place?.block) ?? this.box(this.canvasEl);
    let at: { left: number; top: number; width: number; height: number };
    if (sideways && (after || before)) {
      const left = after && before ? (after.left + after.width + before.left) / 2 : after ? after.left + after.width : before!.left;
      at = { left: left - 1, top: (after ?? before)!.top, width: 3, height: (after ?? before)!.height };
    } else {
      const top = after && before ? (after.top + after.height + before.top) / 2 : after ? after.top + after.height : before ? before.top : around.top + around.height / 2;
      const { left, width } = after ?? before ?? around;
      at = { left, top: top - 1, width, height: 3 };
    }
    Object.assign(line.style, Object.fromEntries(Object.entries(at).map(([k, v]) => [k, `${v}px`])));
    line.setText("");
    if (place) line.createSpan({ text: `in ${blockName(place.block)}` });
  }

  // ------------------------------------------------------------ panel

  private renderPanel() {
    const place = find(this.blocks, this.selected);
    const { scrollTop } = this.panelEl;
    this.closeCode();
    this.panelEl.empty();
    const tabs = this.panelEl.createDiv({ cls: "layout-editor-tabs", attr: { role: "tablist" } });
    const tab = (id: typeof this.tab, text: string) => {
      const b = tabs.createEl("button", { text, attr: { role: "tab", "aria-selected": String(this.tab === id) } });
      b.addEventListener("click", () => {
        this.tab = id;
        this.renderPanel();
        this.panelEl.scrollTop = 0;
      });
    };
    tab("style", "Colours");
    tab("element", place ? blockName(place.block) : "Layout");
    const panel = this.panelEl.createDiv();
    this.updateStyle = null;
    if (this.tab === "style") {
      this.updateStyle = renderStyle(panel, {
        css: () => this.css,
        mode: this.mode,
        setMode: (mode) => {
          this.mode = mode;
          this.renderPanel();
          this.applyStyle(this.canvasEl);
        },
        open: this.openGroups,
        change: (key, value, merge) => this.changeStyle(key, value, merge),
      });
      this.panelEl.scrollTop = scrollTop;
      return;
    }
    if (!place) {
      panel.createEl("h4", { text: "The layout itself" });
      renderLayoutOptions(panel, this.optionsHost());
      this.panelEl.scrollTop = scrollTop;
      return;
    }
    const { block, fixed, parents } = place;
    panel.createEl("h4", { text: blockName(block) });
    if (blockName(block) !== typeName(block)) panel.createDiv({ cls: "layout-editor-kind", text: typeName(block) });

    const row = panel.createDiv("layout-editor-buttons");
    const button = (icon: string, label: string, enabled: boolean, click: () => void) => {
      const b = row.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
      setIcon(b, icon);
      b.disabled = !enabled;
      b.addEventListener("click", click);
    };
    for (const [way, icon, label] of STEPS) {
      const target = step(this.blocks, block.id, way);
      button(icon, label, !!target, () => this.moveBlock(block.id, target));
    }
    button("trash-2", "Remove", !fixed, () => this.deleteBlock(block.id));
    if (fixed) {
      panel.createEl("p", { cls: "setting-item-description", text: `This group belongs to the ${typeName(parents.at(-1)!).toLowerCase()} around it. Select that to move or remove it.` });
    }

    renderOptions(panel, block, this.optionsHost());
    this.panelEl.scrollTop = scrollTop;
  }

  private closeCode() {
    for (const view of this.codeBoxes.splice(0)) view.destroy();
  }

  private optionsHost(): OptionsHost {
    return {
      app: this.app,
      statblocks: this.statblocks,
      layoutId: this.id,
      creature: () => structuredClone(this.creature),
      css: () => this.css,
      mode: this.mode,
      options: () => this.options,
      edit: (id, change, merge = null, typing) => {
        const block = find(this.blocks, id)?.block;
        if (!block) return;
        change(block);
        this.changed(merge && `${id} ${merge}`, typing);
      },
      editLayout: (change, merge = null, typing) => {
        change(this.options);
        this.changed(merge && `layout ${merge}`, typing);
      },
      folds: this.folds,
      own: (view) => this.codeBoxes.push(view),
    };
  }
}

class CreatureModal extends FuzzySuggestModal<string> {
  constructor(app: LayoutEditorView["app"], private pick: (name: string) => void) {
    super(app);
    this.setPlaceholder("Creature to show");
  }
  getItems() {
    return creatures().map((c) => String(c.name));
  }
  getItemText(name: string) {
    return name;
  }
  onChooseItem(name: string) {
    this.pick(name);
  }
}

// ------------------------------------------------------------ adding

interface Choice {
  name: string;
  desc: string;
  make(): Block;
}

class AddModal extends Modal {
  constructor(
    private plugin: OwlbearBestiaryBridge,
    /** Fields the layout already shows. */
    private used: Set<string>,
    private creature: Record<string, unknown>,
    private add: (block: Block) => void,
  ) {
    super(plugin.app);
  }

  private choices(): { title: string; choices: Choice[] }[] {
    const make = (type: string, more: Partial<Block> = {}) => () => ({ ...newBlock(type), ...more });
    const field = (name: string, value?: unknown): Choice => {
      const type = fieldType(name, value);
      const label = fieldName(name);
      const more: Partial<Block> = { properties: [name], conditioned: true };
      if (type === "property" || type === "saves") more.display = label;
      if (type === "traits" || type === "text") more.heading = label;
      return { name: label, desc: name, make: make(type, more) };
    };
    const known = new Map<string, unknown>(Object.keys(FIELDS).map((f) => [f, undefined]));
    // Fields of the user's own, found in their creatures.
    const skip = new Set(["path", "mtime", "bestiary", "layout", "statblock", "source", "note", "extends", "columns", "columnWidth", "forceColumns", "dice", "render", "tags", "aliases"]);
    for (const creature of [this.creature, ...creatures()]) {
      for (const [f, value] of Object.entries(creature)) if (!skip.has(f) && !known.has(f) && !isBlank(value)) known.set(f, value);
    }
    const fields = [...known];
    return [
      {
        title: "Elements",
        choices: [
          { name: "Group", desc: "Keeps elements together, with a heading if you like", make: make("group") },
          { name: "Row", desc: "Elements side by side", make: make("inline") },
          { name: "Divider", desc: "A line", make: make("group", { hasRule: true }) },
          { name: "Heading", desc: "A section with a heading", make: make("group", { heading: "New section" }) },
          { name: "Text", desc: "The same for every creature", make: make("text", { text: "New text" }) },
          { name: "Collapsible", desc: "A section that folds away", make: make("collapse", { heading: "More", open: true }) },
        ],
      },
      { title: "Fields not in this layout", choices: fields.filter(([f]) => !this.used.has(f)).map(([f, v]) => field(f, v)) },
      { title: "Fields already in it", choices: fields.filter(([f]) => this.used.has(f)).map(([f, v]) => field(f, v)) },
      {
        title: "Advanced",
        choices: [
          { name: "Only if", desc: "Shown when a script says so", make: make("ifelse", { conditions: [{ condition: "", nested: [newBlock("group")] }] }) },
          { name: "Script", desc: "Drawn by your own JavaScript", make: make("javascript") },
          { name: "Button", desc: "Runs a command or script", make: make("action") },
          { name: "Another layout", desc: "Everything in it", make: make("layout") },
        ],
      },
    ];
  }

  onOpen() {
    this.titleEl.setText("Add an element");
    this.modalEl.addClass("layout-editor-adder");
    const search = this.contentEl.createEl("input", { type: "search", placeholder: "Search, or type a new field's name" });
    const results = this.contentEl.createDiv();
    const groups = this.choices();
    const pick = (choice: Choice) => {
      this.close();
      this.add(choice.make());
    };
    const show = () => {
      results.empty();
      const query = search.value.trim().toLowerCase();
      let first: Choice | null = null;
      const section = (title: string, choices: Choice[]) => {
        if (!choices.length) return;
        first ??= choices[0];
        results.createEl("h6", { text: title });
        for (const choice of choices) {
          const b = results.createEl("button", { cls: "layout-editor-choice" });
          b.createSpan({ text: choice.name });
          b.createEl("small", { text: choice.desc });
          b.addEventListener("click", () => pick(choice));
        }
      };
      for (const { title, choices } of groups) section(title, choices.filter((c) => `${c.name} ${c.desc}`.toLowerCase().includes(query)));
      // A field no creature has yet.
      const name = query.replace(/\s+/g, "_");
      if (/^\w+$/.test(name) && !groups.some((g) => g.choices.some((c) => c.desc === name))) {
        const own = (type: string, desc: string, more: Partial<Block>): Choice => ({
          name: `${fieldName(name)}: ${desc}`,
          desc: name,
          make: () => ({ ...newBlock(type), properties: [name], conditioned: true, ...more }),
        });
        section("New field", [
          own("property", "one line", { display: fieldName(name) }),
          own("traits", "a list like actions", { heading: fieldName(name) }),
          own("text", "text", { heading: fieldName(name) }),
        ]);
      }
      return first as Choice | null;
    };
    let first = show();
    search.addEventListener("input", () => (first = show()));
    search.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || !first) return;
      event.preventDefault();
      pick(first);
    });
    search.focus();
  }

  onClose() {
    this.contentEl.empty();
  }
}
