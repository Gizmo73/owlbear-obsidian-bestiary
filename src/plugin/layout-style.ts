// The layout editor's Colours tab. It only reports changes; the editor shows and stores them.

import { Menu, setIcon } from "obsidian";
import { styleDefaults } from "#statblocks/editing";
import {
  STYLE_GROUPS,
  fontName,
  fontValue,
  fullName,
  isKey,
  isSet,
  linkable,
  parseSize,
  raw,
  resolve,
  sliderRange,
  type Css,
  type Mode,
  type StyleItem,
} from "../shared/layout-style";

export interface StyleHost {
  css(): Css;
  mode: Mode;
  setMode(mode: Mode): void;
  /** Names of the groups that are open; kept by the editor. */
  open: Set<string>;
  /** `merge`: more of the same change may follow (a slider being dragged). */
  change(key: string, value: string | null, merge: boolean): void;
}

const MODES: [Mode, string][] = [
  ["none", "Both"],
  ["moonstone", "Light"],
  ["obsidian", "Dark"],
];
const CHOICES: Record<string, [string, string][]> = {
  weight: [["normal", "Normal"], ["bold", "Bold"], ...["100", "200", "300", "400", "500", "600", "700", "800", "900"].map((n): [string, string] => [n, n])],
  style: [["normal", "Upright"], ["italic", "Italic"]],
  variant: [["normal", "As typed"], ["small-caps", "Small capitals"], ["all-small-caps", "All small capitals"]],
};

/** Fills `panel`; returns what brings it up to date after a change. */
export function renderStyle(panel: HTMLElement, host: StyleHost): () => void {
  const updates: (() => void)[] = [];
  const modes = panel.createDiv("layout-editor-modes");
  modes.createSpan({ text: "Set for" });
  for (const [mode, label] of MODES) {
    const b = modes.createEl("button", { text: label, attr: { "aria-pressed": String(mode === host.mode) } });
    b.toggleClass("mod-cta", mode === host.mode);
    b.addEventListener("click", () => host.setMode(mode));
  }
  const fonts = panel.createEl("datalist", { attr: { id: "layout-editor-fonts" } });
  for (const [value, label] of [["var(--font-text)", "The font of your notes"], ["var(--font-interface)", "The font of Obsidian itself"]]) fonts.createEl("option", { text: label, attr: { value } });

  for (const group of STYLE_GROUPS) {
    const details = panel.createEl("details", { cls: "layout-editor-style", attr: { "data-group": group.name } });
    details.open = host.open.has(group.name);
    details.createEl("summary", { text: group.name });
    details.addEventListener("toggle", () => (details.open ? host.open.add(group.name) : host.open.delete(group.name)));
    for (const item of group.items) updates.push(row(details, host, item, fonts));
  }
  const update = () => updates.forEach((f) => f());
  update();
  return update;
}

function row(parent: HTMLElement, host: StyleHost, item: StyleItem, fonts: HTMLElement): () => void {
  const el = parent.createDiv({ cls: "layout-editor-style-row", attr: { "data-key": item.key } });
  const info = el.createDiv();
  info.createDiv({ text: item.label });
  const note = info.createEl("small");
  const control = el.createDiv("layout-editor-style-control");
  const now = () => resolve(host.css(), item.key, host.mode, styleDefaults);
  const show = controlFor(control, host, item, fonts);

  const button = (icon: string, label: string, click: (event: MouseEvent) => void) => {
    const b = el.createEl("button", { cls: "clickable-icon", attr: { "aria-label": `${label}: ${item.label}` } });
    setIcon(b, icon);
    b.addEventListener("click", click);
    return b;
  };
  const link = button("link", "Same as", (event) => {
    const menu = new Menu();
    const current = raw(host.css(), item.key, host.mode, styleDefaults);
    for (const key of linkable(host.css(), item.key, host.mode, styleDefaults)) {
      menu.addItem((i) => i.setTitle(fullName(key)).setChecked(key === current).onClick(() => host.change(item.key, key, false)));
    }
    menu.showAtMouseEvent(event);
  });
  const reset = button("rotate-ccw", "Reset", () => host.change(item.key, null, false));

  return () => {
    const value = raw(host.css(), item.key, host.mode, styleDefaults);
    link.toggleClass("is-active", isKey(value));
    reset.disabled = !isSet(host.css(), item.key, host.mode);
    const others = MODES.slice(1).filter(([m]) => host.mode === "none" && isSet(host.css(), item.key, m));
    note.setText(
      [isKey(value) ? `Same as ${fullName(value)}` : (item.desc ?? ""), ...others.map(([, label]) => `${label} mode has its own`)].filter(Boolean).join(". "),
    );
    show(now());
  };
}

/** What a value is set with; returns what shows one. A box being typed in is left alone. */
function controlFor(el: HTMLElement, host: StyleHost, item: StyleItem, fonts: HTMLElement): (value: string | null) => void {
  const label = { "aria-label": item.label };
  const busy = (input: HTMLElement) => input.ownerDocument.activeElement === input;
  if (item.kind === "color") {
    const input = el.createEl("input", { type: "color", attr: label });
    input.addEventListener("input", () => host.change(item.key, input.value, true));
    return (value) => (input.value = hex(value));
  }
  if (item.kind === "size" || item.kind === "number") {
    const slider = el.createEl("input", { type: "range", attr: { ...label, "aria-label": `${item.label} slider` } });
    const box = el.createEl("input", { type: "text", attr: label });
    let unit = item.kind === "size" ? "px" : "";
    slider.addEventListener("input", () => host.change(item.key, `${Number(slider.value)}${unit}`, true));
    box.addEventListener("input", () => {
      const typed = box.value.trim();
      const size = parseSize(typed);
      // Half typed ("1." or "1e") isn't a value yet.
      if (size && ["", "px", "em", "rem", "%", "pt"].includes(size.unit)) host.change(item.key, size.unit || item.kind === "number" || !size.amount ? typed : `${typed}px`, true);
      else if (/^(calc|var|min|max|clamp)\(.*\)$/.test(typed)) host.change(item.key, typed, true);
    });
    box.addEventListener("change", () => (box.value = resolve(host.css(), item.key, host.mode, styleDefaults) ?? ""));
    return (value) => {
      const size = parseSize(value);
      if (size && item.kind === "size") unit = size.unit || "px";
      if (!busy(slider)) {
        const range = sliderRange(item, size);
        for (const key of ["min", "max", "step"] as const) slider[key] = String(range[key]);
      }
      slider.value = String(size?.amount ?? (item.kind === "number" ? 1.5 : 0));
      if (!busy(box)) box.value = value ?? "";
    };
  }
  if (item.kind === "font") {
    const input = el.createEl("input", { type: "text", attr: { ...label, list: fonts.id, spellcheck: "false" } });
    input.addEventListener("focus", () => void listFonts(fonts), { once: true });
    input.addEventListener("input", () => {
      if (input.value.trim()) host.change(item.key, fontValue(input.value), true);
    });
    return (value) => {
      if (!busy(input)) input.value = fontName(value);
    };
  }
  const select = el.createEl("select", { cls: "dropdown", attr: label });
  select.addEventListener("change", () => host.change(item.key, select.value, false));
  return (value) => {
    select.empty();
    const choices = [...CHOICES[item.kind]];
    if (!choices.some(([v]) => v === value)) choices.unshift([value ?? "", value ?? "Not set"]);
    for (const [v, text] of choices) select.createEl("option", { text, attr: { value: v } });
    select.value = value ?? "";
  };
}

/** Any CSS colour the way a colour box wants it (it can't show see-through ones). */
export function hex(value: string | null): string {
  const paint = document.createElement("canvas").getContext("2d")!;
  paint.fillStyle = "#000000";
  paint.fillStyle = value ?? "";
  const colour = paint.fillStyle;
  if (colour.startsWith("#")) return colour;
  const parts = colour.match(/[\d.]+/g) ?? [];
  return `#${[0, 1, 2].map((i) => Number(parts[i] ?? 0).toString(16).padStart(2, "0")).join("")}`;
}

/** The fonts on this computer as suggestions, where the app lets us see them. */
async function listFonts(list: HTMLElement) {
  if (list.dataset.filled) return;
  list.dataset.filled = "yes";
  try {
    const found = await (window as unknown as { queryLocalFonts?(): Promise<{ family: string }[]> }).queryLocalFonts?.();
    for (const family of new Set(found?.map((f) => f.family))) list.createEl("option", { attr: { value: family } });
  } catch {
    // Any font can still be typed.
  }
}
