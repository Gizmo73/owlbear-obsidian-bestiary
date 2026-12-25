// A working stand-in for Obsidian: vault, metadata cache, workspace and the UI classes the statblock
// code uses. test/statblocks.mjs runs the built plugin (dist/) on top of it in a browser.
import { dump, load as yamlLoad } from "js-yaml";

type Any = any;
const w = window as Any;

// ------------------------------------------------------------ Obsidian's additions to the DOM and builtins
function make(tag: string, o: Any = {}, fill?: (el: Any) => void): Any {
  const el = document.createElement(tag) as Any;
  if (typeof o === "string") o = { cls: o };
  if (o.cls) el.className = [o.cls].flat().join(" ");
  if (o.text !== undefined) typeof o.text === "string" ? (el.textContent = o.text) : el.append(o.text);
  for (const [k, v] of Object.entries(o.attr ?? {})) if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  for (const k of ["href", "title", "type", "value", "placeholder"]) if (o[k]) el.setAttribute(k, o[k]);
  fill?.(el);
  return el;
}
const nodeMethods: Any = {
  createEl(tag: string, o: Any, f: Any) { const el = make(tag, o, f); this.appendChild(el); return el; },
  createDiv(o: Any, f: Any) { return this.createEl("div", o, f); },
  createSpan(o: Any, f: Any) { return this.createEl("span", o, f); },
  detach() { this.parentNode?.removeChild(this); },
  empty() { while (this.firstChild) this.removeChild(this.firstChild); },
  appendText(t: string) { this.append(t); },
};
const elementMethods: Any = {
  addClass(...c: string[]) { this.classList.add(...c); },
  addClasses(c: string[]) { this.classList.add(...c); },
  removeClass(...c: string[]) { this.classList.remove(...c); },
  toggleClass(c: string | string[], on: boolean) { for (const x of [c].flat()) this.classList.toggle(x, on); },
  hasClass(c: string) { return this.classList.contains(c); },
  setText(t: string) { this.textContent = t; },
  onClickEvent(fn: Any) { this.addEventListener("click", fn); },
  setAttr(k: string, v: Any) { this.setAttribute(k, String(v)); },
  on(type: string, selector: string, fn: (e: Event, t: Element) => void) {
    this.addEventListener(type, (e: Event) => { const t = (e.target as Element).closest?.(selector); if (t) fn(e, t); });
  },
};
Object.assign(Node.prototype, nodeMethods);
Object.assign(HTMLElement.prototype, elementMethods);
w.createEl = make;
w.createDiv = (o: Any, f: Any) => make("div", o, f);
w.createSpan = (o: Any, f: Any) => make("span", o, f);
w.createFragment = (f: Any) => { const el = document.createDocumentFragment(); f?.(el); return el; };
Object.defineProperty(String.prototype, "contains", { value: String.prototype.includes });
Object.defineProperty(Array.prototype, "contains", { value: Array.prototype.includes });

// ------------------------------------------------------------ events and components
class Events {
  private handlers = new Map<string, Set<Any>>();
  on(name: string, fn: Any) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name)!.add(fn);
    return { off: () => this.handlers.get(name)!.delete(fn) };
  }
  offref(ref: Any) { ref.off(); }
  trigger(name: string, ...args: Any[]) { for (const fn of [...(this.handlers.get(name) ?? [])]) fn(...args); }
  count(name: string) { return this.handlers.get(name)?.size ?? 0; }
}
export class Component {
  _loaded = false;
  _children: Component[] = [];
  _cleanups: (() => void)[] = [];
  load() { if (this._loaded) return; this._loaded = true; this.onload(); this._children.forEach((c) => c.load()); }
  unload() {
    if (!this._loaded) return;
    this._loaded = false;
    this._children.splice(0).forEach((c) => c.unload());
    this._cleanups.splice(0).forEach((f) => f());
    this.onunload();
  }
  onload(): Any {}
  onunload(): Any {}
  addChild<T extends Component>(c: T): T { this._children.push(c); if (this._loaded) c.load(); return c; }
  removeChild<T extends Component>(c: T): T { this._children = this._children.filter((x) => x !== c); c.unload(); return c; }
  register(f: () => void) { this._cleanups.push(f); }
  registerEvent(ref: Any) { this.register(() => ref?.off()); }
}
export class MarkdownRenderChild extends Component { constructor(public containerEl: HTMLElement) { super(); } }

// ------------------------------------------------------------ vault
export class TAbstractFile { path = ""; name = ""; }
export class TFile extends TAbstractFile { basename = ""; extension = ""; stat = { mtime: 0 }; }
export class TFolder extends TAbstractFile { children: TAbstractFile[] = []; }
export const normalizePath = (p: string) => p.replace(/\/+/g, "/").replace(/^\/|\/$/g, "") || "/";
export function getFrontMatterInfo(text: string) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  return { exists: !!m, frontmatter: m?.[1] ?? "", from: 0, to: 0, contentStart: m?.[0].length ?? 0 };
}
export const parseYaml = (t: string) => yamlLoad(t);
export const stringifyYaml = (o: unknown) => dump(o, { lineWidth: -1 });
export const parseFrontMatterAliases = (fm: Any) => (fm?.aliases ? [fm.aliases].flat() : null);

export class App {
  /** Notes. */
  notes = new Map<string, TFile>();
  text = new Map<string, string>();
  /** Everything else, by path (plugin data, backups). */
  disk = new Map<string, string>();
  dirs = new Set<string>();
  leaves: Any[] = [];
  views = new Map<string, Any>();
  clock = 1;
  events = new Events();
  setting = {};
  commands = { listCommands: () => [{ id: "app:dark", name: "Use dark mode" }], executeCommandById: () => {} };
  plugins = { enabledPlugins: new Set<string>(), getPlugin: () => null };
  metadataCache: Any = Object.assign(new Events(), {
    initialized: true,
    getLinkSuggestions: () => [],
    getFileCache: (f: TFile) => { const i = getFrontMatterInfo(this.text.get(f.path) ?? ""); return i.exists ? { frontmatter: yamlLoad(i.frontmatter) } : {}; },
    getFirstLinkpathDest: (p: string) => [...this.notes.values()].find((f) => f.basename === p) ?? null,
    getCache: () => null,
  });
  vault: Any = Object.assign(new Events(), {
    configDir: ".obsidian",
    getName: () => "Test Vault",
    getFileByPath: (p: string) => this.notes.get(p) ?? null,
    getMarkdownFiles: () => [...this.notes.values()],
    read: async (f: TFile) => this.text.get(f.path),
    process: async (f: TFile, fn: Any) => { const t = fn(this.text.get(f.path)); if (t !== this.text.get(f.path)) this.save(f.path, t); return t; },
    getAllLoadedFiles: () => [...this.notes.values()],
    cachedRead: async (f: TFile) => this.text.get(f.path),
    getAbstractFileByPath: (p: string) => {
      if (this.notes.has(p)) return this.notes.get(p);
      const children = [...this.notes.values()].filter((f) => p === "/" || f.path.startsWith(`${p}/`));
      return children.length ? Object.assign(new TFolder(), { path: p, children }) : null;
    },
    adapter: {
      exists: async (p: string) => this.disk.has(p) || this.dirs.has(p),
      read: async (p: string) => { if (!this.disk.has(p)) throw new Error(`ENOENT ${p}`); return this.disk.get(p); },
      write: async (p: string, t: string) => { if (!this.dirs.has(p.slice(0, p.lastIndexOf("/")))) throw new Error(`ENOENT ${p}`); this.disk.set(p, t); },
      mkdir: async (p: string) => { this.dirs.add(p); },
      remove: async (p: string) => { this.disk.delete(p); },
      list: async (p: string) => ({ files: [...this.disk.keys()].filter((f) => f.startsWith(`${p}/`)), folders: [] }),
    },
  });
  fileManager: Any = {
    processFrontMatter: async (f: TFile, fn: Any) => {
      const text = this.text.get(f.path) ?? "";
      const info = getFrontMatterInfo(text);
      const properties: Any = (info.exists && yamlLoad(info.frontmatter)) || {};
      fn(properties);
      this.save(f.path, `---\n${stringifyYaml(properties)}---\n${text.slice(info.contentStart).replace(/^\n/, info.exists ? "" : "\n")}`);
    },
  };
  workspace: Any = Object.assign(new Events(), {
    onLayoutReady: (fn: () => void) => void setTimeout(fn, 0),
    getActiveViewOfType: () => null,
    openLinkText: (...a: Any[]) => { (w.__opened ??= []).push(a); },
    getLeavesOfType: (t: string) => this.leaves.filter((l) => l.type === t),
    revealLeaf: async () => {},
    getLeaf: () => w.__app.workspace.getRightLeaf(),
    getRightLeaf: () => {
      const leaf: Any = {
        parent: { children: [] },
        getViewState: () => ({ type: leaf.type, state: leaf.view?.getState?.() ?? {} }),
        setViewState: async ({ type, state }: Any) => { leaf.type = type; leaf.view = this.views.get(type)(leaf); document.body.append(leaf.view.containerEl); if (state) { leaf.view.load(); await leaf.view.onOpen(); await leaf.view.setState(state, {}); } },
        detach: () => { leaf.detached = true; this.leaves = this.leaves.filter((l) => l !== leaf); },
      };
      this.leaves.push(leaf);
      return leaf;
    },
  });
  /** Save a note, as Obsidian does: the metadata cache then says it changed. */
  save(path: string, text: string) {
    const f = this.notes.get(path) ?? new TFile();
    const name = path.slice(path.lastIndexOf("/") + 1);
    Object.assign(f, { path, name, basename: name.replace(/\.md$/, ""), extension: "md", stat: { mtime: ++this.clock } });
    this.notes.set(path, f);
    this.text.set(path, text);
    this.metadataCache.trigger("changed", f);
  }
}

export class Plugin extends Component {
  commands: Any[] = [];
  processors: Record<string, Any> = {};
  tabs: Any[] = [];
  protocols: Record<string, Any> = {};
  constructor(public app: App, public manifest: Any) { super(); }
  private get file() { return `.obsidian/plugins/${this.manifest.id}/data.json`; }
  async loadData() { return this.app.disk.has(this.file) ? JSON.parse(this.app.disk.get(this.file)!) : null; }
  async saveData(d: unknown) { this.app.disk.set(this.file, JSON.stringify(d)); }
  addStatusBarItem() { if (!Platform.isDesktopApp) throw new Error("no status bar on mobile"); return document.body.createDiv("status-bar-item"); }
  addSettingTab(t: Any) { this.tabs.push(t); }
  addCommand(c: Any) { this.commands.push(c); }
  addRibbonIcon() { return make("div"); }
  registerHoverLinkSource() {}
  registerEditorSuggest(s: Any) { w.__suggest = s; }
  registerObsidianProtocolHandler(n: string, f: Any) { this.protocols[n] = f; }
  registerBasesView(id: string, r: Any) { (w.__bases ??= {})[id] = r; return true; }
  registerView(t: string, f: Any) { this.app.views.set(t, f); this.register(() => this.app.views.delete(t)); }
  registerMarkdownCodeBlockProcessor(l: string, f: Any) { if (this.processors[l]) throw new Error("already registered"); this.processors[l] = f; }
}

// ------------------------------------------------------------ views and windows
export class BasesView extends Component {
  app: App = w.__app;
  config: Any; data: Any;
  constructor(controller: Any) { super(); this.config = controller.config; }
}
export class NullValue {}
export const Keymap = { isModEvent: (e: MouseEvent) => (e.ctrlKey || e.button === 1 ? "tab" : false) };
export class ItemView extends Component {
  containerEl = make("div");
  contentEl: Any;
  app: App;
  constructor(public leaf: Any) { super(); this.app = w.__app; this.containerEl.createDiv(); this.contentEl = this.containerEl.createDiv("view-content"); }
  async setState() {}
  onPaneMenu() {}
  registerDomEvent() {}
}
export class Modal {
  modalEl = make("div", "modal");
  titleEl = this.modalEl.createDiv("modal-title");
  contentEl = this.modalEl.createDiv("modal-content");
  containerEl = make("div", "modal-container");
  scope = new (class { register() {} })();
  constructor(public app: App) { this.containerEl.append(this.modalEl); }
  open() { document.body.append(this.containerEl); this.onOpen(); }
  close() { if (!this.containerEl.isConnected) return; this.containerEl.remove(); this.onClose(); }
  onOpen(): Any {}
  onClose(): Any {}
}
export class PluginSettingTab { containerEl: Any = make("div"); constructor(public app: App, public plugin: Any) {} hide() {} }
export class Notice { constructor(m: Any) { w.__notices.push(typeof m === "string" ? m : m.textContent); } }
export class Menu {
  items: Any[] = [];
  addItem(f: Any) {
    const i: Any = new Proxy({} as Any, { get: (t, k) => (k === "title" || k === "click" || k === "checked" ? t[k] : (v: Any) => { if (k === "setTitle") t.title = v; if (k === "onClick") t.click = v; if (k === "setChecked") t.checked = v; return i; }) });
    f(i);
    this.items.push(i);
    return this;
  }
  showAtMouseEvent() {
    const el = (document.body as Any).createDiv({ cls: "menu" });
    for (const i of this.items) el.createDiv({ cls: "menu-item", text: (i.checked ? "✓ " : "") + i.title }).addEventListener("click", () => { el.remove(); i.click?.(); });
  }
  addSeparator() { return this; }
}
/** Lists everything that contains what's typed; a click picks. */
export class FuzzySuggestModal extends Modal {
  setPlaceholder() {}
  open() {
    const self = this as Any;
    const input = self.contentEl.createEl("input", { cls: "prompt-input" });
    const list = self.contentEl.createDiv();
    const show = () => {
      list.empty();
      for (const item of self.getItems()) {
        const text = self.getItemText(item);
        if (text.toLowerCase().includes(input.value.toLowerCase())) list.createDiv({ cls: "suggestion-item", text }).addEventListener("click", () => { self.close(); self.onChooseItem(item); });
      }
    };
    input.addEventListener("input", show);
    show();
    super.open();
  }
}
export class Scope { register() {} }

class Control {
  disabled = false;
  then(f: Any) { f(this); return this; }
  setDisabled(v: boolean) { this.disabled = v; return this; }
}
delete (Control.prototype as Any).then; // a "then" would make these look like promises
class ValueControl extends Control {
  inputEl: Any;
  private fn: Any;
  constructor(el: HTMLElement, tag = "input") { super(); this.inputEl = (el as Any).createEl(tag); this.inputEl.addEventListener("change", () => this.fn?.(this.inputEl.value)); }
  setValue(v: string) { this.inputEl.value = v; return this; }
  getValue() { return this.inputEl.value; }
  setPlaceholder(v: string) { this.inputEl.placeholder = v; return this; }
  onChange(f: Any) { this.fn = f; return this; }
  onChanged() { this.fn?.(this.getValue()); }
}
export class TextComponent extends ValueControl {}
export class SearchComponent extends ValueControl { clearButtonEl = make("div"); }
export class TextAreaComponent extends ValueControl { constructor(el: HTMLElement) { super(el, "textarea"); } }
export class DropdownComponent extends ValueControl {
  selectEl: Any;
  constructor(el: HTMLElement) { super(el, "select"); this.selectEl = this.inputEl; }
  addOption(value: string, text: string) { this.inputEl.createEl("option", { value, text }); return this; }
  addOptions(o: Record<string, string>) { for (const [k, v] of Object.entries(o)) this.addOption(k, v); return this; }
}
export class ToggleComponent extends Control {
  toggleEl: Any; private v = false; private fn: Any;
  constructor(el: HTMLElement) { super(); this.toggleEl = (el as Any).createDiv("checkbox-container"); this.toggleEl.onclick = () => { this.v = !this.v; this.fn?.(this.v); }; }
  setValue(v: boolean) { this.v = v; return this; }
  getValue() { return this.v; }
  onChange(f: Any) { this.fn = f; return this; }
  setTooltip() { return this; }
}
export class ColorComponent extends ValueControl { constructor(el: HTMLElement) { super(el); this.inputEl.type = "color"; } }
export class SliderComponent extends ValueControl {
  constructor(el: HTMLElement) { super(el); this.inputEl.type = "range"; this.inputEl.addEventListener("input", () => undefined); }
  setLimits(min: number, max: number, step: number) { Object.assign(this.inputEl, { min, max, step }); return this; }
  setDynamicTooltip() { return this; }
  getValue(): Any { return Number(this.inputEl.value); }
}
export class ButtonComponent extends Control {
  buttonEl: Any;
  constructor(el: HTMLElement) { super(); this.buttonEl = (el as Any).createEl("button"); }
  setButtonText(t: string) { this.buttonEl.textContent = t; return this; }
  setIcon(i: string) { this.buttonEl.dataset.icon = i; return this; }
  setTooltip(t: string) { this.buttonEl.setAttribute("aria-label", t); return this; }
  setCta() { this.buttonEl.classList.add("mod-cta"); return this; }
  setWarning() { return this; }
  setClass(c: string) { this.buttonEl.classList.add(c); return this; }
  onClick(f: Any) { this.buttonEl.onclick = f; return this; }
}
export class ExtraButtonComponent extends ButtonComponent { extraSettingsEl = this.buttonEl; }
export class Setting {
  settingEl: Any; infoEl: Any; nameEl: Any; descEl: Any; controlEl: Any; components: Any[] = [];
  constructor(el: HTMLElement) {
    this.settingEl = (el as Any).createDiv("setting-item");
    this.infoEl = this.settingEl.createDiv("setting-item-info");
    this.nameEl = this.infoEl.createDiv("setting-item-name");
    this.descEl = this.infoEl.createDiv("setting-item-description");
    this.controlEl = this.settingEl.createDiv("setting-item-control");
  }
  setName(t: Any) { this.nameEl.replaceChildren(t); return this; }
  setDesc(t: Any) { this.descEl.replaceChildren(t); return this; }
  setHeading() { this.settingEl.classList.add("setting-item-heading"); return this; }
  setClass(c: string) { this.settingEl.classList.add(c); return this; }
  setDisabled() { return this; }
  private add(C: Any, f: Any) { const c = new C(this.controlEl); this.components.push(c); f(c); return this; }
  addText(f: Any) { return this.add(TextComponent, f); }
  addSearch(f: Any) { return this.add(SearchComponent, f); }
  addColorPicker(f: Any) { return this.add(ColorComponent, f); }
  addSlider(f: Any) { return this.add(SliderComponent, f); }
  addTextArea(f: Any) { return this.add(TextAreaComponent, f); }
  addDropdown(f: Any) { return this.add(DropdownComponent, f); }
  addToggle(f: Any) { return this.add(ToggleComponent, f); }
  addButton(f: Any) { return this.add(ButtonComponent, f); }
  addExtraButton(f: Any) { return this.add(ExtraButtonComponent, f); }
}
export class AbstractInputSuggest<T> {
  /** What the open list shows. */
  shown: Any[] = [];
  constructor(public app: App, public inputEl: Any) {
    (w.__inputSuggests ??= []).push(this);
    inputEl.addEventListener("input", () => { this.shown = (this as Any).getSuggestions(inputEl.value); });
  }
  onSelect(f: Any) { (this as Any).cb = f; return this; }
  selectSuggestion(v: T, e: Any) { (this as Any).cb?.(v, e); }
  setValue() {}
  close() {}
}
export class EditorSuggest<T> { context: Any = null; constructor(public app: App) {} close() {} }
export class MarkdownView {
  constructor(public file: TFile, public text: string) {}
  getViewData() { return this.text; }
  async save() { w.__app.save(this.file.path, this.text); }
}
export const MarkdownRenderer = {
  async render(_app: Any, md: string, el: Any) {
    const p = el.createEl("p");
    p.innerHTML = md.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\[\[(.+?)\]\]/g, '<a class="internal-link">$1</a>').replace(/\n/g, "<br>");
  },
  async renderMarkdown(md: string, el: Any) { return MarkdownRenderer.render(null, md, el); },
};
export const Platform: Any = w.__platform;
export const setIcon = (el: Any, i: string) => { el.dataset.icon = i; };
export const addIcon = () => {};
export const getIconIds = () => ["lucide-sword", "lucide-dog"];
export const renderMatches = (el: Any, t: string) => el.append(t);
export const prepareFuzzySearch = (q: string) => (t: string) => (t.toLowerCase().includes(q.toLowerCase()) ? { score: 0, matches: [] } : null);
export const prepareSimpleSearch = prepareFuzzySearch;
export const sortSearchResults = () => {};
export const debounce = (fn: Any, ms = 0, reset = false) => {
  let t: Any = null, last: Any[];
  return (...a: Any[]) => { last = a; if (t && !reset) return; clearTimeout(t); t = setTimeout(() => { t = null; fn(...last); }, ms); };
};
