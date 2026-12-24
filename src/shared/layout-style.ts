// Colours, fonts and spacing of a layout: what there is to set and what a value comes to.
// A value is CSS, or the name of another setting to be the same as that one ("ruleColor").

export type Values = Record<string, string | null | undefined>;
/** As stored in a layout (`cssProperties`), with separate values for light and dark mode in it. */
export type Css = Record<string, unknown>;
export type Mode = "none" | "moonstone" | "obsidian"; // both, light, dark

export type Kind = "color" | "font" | "size" | "number" | "weight" | "style" | "variant";
export interface StyleItem {
  key: string;
  label: string;
  kind: Kind;
  /** Of the slider, in px (or without a unit). */
  max?: number;
  desc?: string;
}
export interface StyleGroup {
  name: string;
  /** The kinds of element it's about. */
  types: string[];
  items: StyleItem[];
}

const item = (key: string, label: string, kind: Kind, max?: number, desc?: string): StyleItem => ({ key, label, kind, max, desc });
/** Font, colour, size and weight, and style or variant if it has one. */
const text = (key: string, label: string, last?: "style" | "variant"): StyleItem[] => {
  const named = (what: string) => (label ? `${label} ${what}` : what[0].toUpperCase() + what.slice(1));
  return [
    item(`${key}Color`, named("colour"), "color"),
    item(key, named("font"), "font"),
    item(`${key}Size`, named("size"), "size", 48),
    item(`${key}Weight`, named("weight"), "weight"),
    ...(last ? [item(`${key}${last === "style" ? "Style" : "Variant"}`, named(last === "style" ? "style" : "capitals"), last)] : []),
  ];
};

export const STYLE_GROUPS: StyleGroup[] = [
  {
    name: "Main",
    types: ["text"],
    items: [
      item("primaryColor", "Main colour", "color", undefined, "Other colours follow it unless they have their own."),
      item("ruleColor", "Accent colour", "color", undefined, "Also the colour of dividers."),
      item("backgroundColor", "Background", "color"),
      item("fontColor", "Text colour", "color"),
      item("contentFont", "Text font", "font"),
      item("contentFontSize", "Text size", "size", 30),
      item("fontWeight", "Strong weight", "weight", undefined, "Used by the title unless it has its own."),
    ],
  },
  { name: "Title", types: ["heading"], items: text("headingFont", "", "variant") },
  { name: "Subheading", types: ["subheading"], items: text("subheadingFont", "", "style") },
  { name: "Properties", types: ["property", "saves"], items: [...text("propertyNameFont", "Label", "variant"), ...text("propertyFont", "Value", "variant")] },
  {
    name: "Section headings",
    types: ["group", "inline", "collapse"],
    items: [
      ...text("sectionHeadingFont", "", "variant"),
      item("sectionHeadingBorderColor", "Line colour", "color"),
      item("sectionHeadingBorderSize", "Line thickness", "size", 8),
    ],
  },
  { name: "Traits and actions", types: ["traits", "spells"], items: [...text("traitsNameFont", "Name", "style"), ...text("traitsFont", "Text", "style")] },
  {
    name: "Spacing",
    types: [],
    items: [
      item("blockSpacing", "Between elements", "size", 24),
      item("ruleSpacing", "Around dividers", "size", 30),
      item("sectionHeadingSpaceAbove", "Above section headings", "size", 40),
      item("sectionHeadingSpaceBelow", "Below section headings", "size", 30),
      item("contentPadding", "Inside the edge", "size", 40),
      item("propertyLineHeight", "Line height of properties", "number", 3),
      item("contentLineHeight", "Line height of text", "number", 3),
    ],
  },
  {
    name: "Edge, bars and shadow",
    types: [],
    items: [
      item("barColor", "Bar colour", "color"),
      item("barBorderColor", "Bar outline colour", "color"),
      item("barBorderSize", "Bar outline", "size", 8),
      item("borderColor", "Edge colour", "color"),
      item("borderSize", "Edge", "size", 8),
      item("boxShadowColor", "Shadow colour", "color"),
      item("boxShadowBlur", "Shadow blur", "size", 60),
      item("boxShadowXOffset", "Shadow sideways", "size", 30),
      item("boxShadowYOffset", "Shadow downwards", "size", 30),
    ],
  },
  {
    name: "Image",
    types: ["image"],
    items: [
      item("imageWidth", "Width", "size", 400),
      item("imageHeight", "Height", "size", 400),
      item("imageBorderSize", "Outline", "size", 10),
      item("imageBorderColor", "Outline colour", "color"),
    ],
  },
];

/** What spacing is unless a layout sets it (layouts don't store it then). Text follows the note's line height. */
export const SPACING: Values = {
  blockSpacing: "0.25rem",
  ruleSpacing: "0.5em",
  sectionHeadingSpaceAbove: "0px",
  sectionHeadingSpaceBelow: "0.3em",
  contentPadding: "0.5em",
  propertyLineHeight: "1.4",
  contentLineHeight: null,
};

const ITEMS = new Map(STYLE_GROUPS.flatMap((g) => g.items.map((i) => [i.key, { ...i, group: g.name }] as const)));
export const isKey = (value: unknown): value is string => typeof value === "string" && ITEMS.has(value);
/** "Title: Colour", "Main colour" */
export function fullName(key: string): string {
  const found = ITEMS.get(key);
  if (!found) return key;
  return found.group === "Main" ? found.label : `${found.group}: ${found.label}`;
}

const own = (css: Css, mode: Mode): Values => (mode === "none" ? css : (css[mode] ?? {})) as Values;

/** Set for this mode by the layout itself. */
export const isSet = (css: Css, key: string, mode: Mode) => own(css, mode)[key] != null;

export function raw(css: Css, key: string, mode: Mode, defaults: Values): string | null {
  return own(css, mode)[key] ?? (css as Values)[key] ?? defaults[key] ?? SPACING[key] ?? null;
}

/** The CSS a setting comes to, following the ones it's the same as. */
export function resolve(css: Css, key: string, mode: Mode, defaults: Values): string | null {
  const seen = new Set<string>();
  let at = key;
  while (!seen.has(at)) {
    seen.add(at);
    const value = raw(css, at, mode, defaults);
    if (!isKey(value)) return value;
    at = value;
  }
  return null; // goes round in circles
}

/** The settings this one can be the same as: of its kind, and not following it already. */
export function linkable(css: Css, key: string, mode: Mode, defaults: Values): string[] {
  const kind = ITEMS.get(key)?.kind;
  const follows = (other: string) => {
    const seen = new Set<string>();
    for (let at: string | null = other; isKey(at) && !seen.has(at); at = raw(css, at, mode, defaults)) {
      if (at === key) return true;
      seen.add(at);
    }
    return false;
  };
  return [...ITEMS.values()].filter((i) => i.kind === kind && !follows(i.key)).map((i) => i.key);
}

/** Change a setting in `css`; null goes back to the default (or, for one mode, to what both have). */
export function setStyle(css: Css, key: string, value: string | null, mode: Mode): void {
  if (mode !== "none") css[mode] ??= {};
  const values = own(css, mode);
  if (value === null) delete values[key];
  else values[key] = value;
  if (mode !== "none" && !Object.keys(values).length) delete css[mode];
}

const variable = (key: string) => `--statblock-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;

/** Every variable as this layout sets it; empty if it sets nothing. */
export function variables(css: Css, mode: Mode, defaults: Values): [string, string][] {
  if (!Object.keys(css).length) return [];
  return [...new Set([...Object.keys(defaults), ...ITEMS.keys()])].map((key) => {
    const value = raw(css, key, mode, defaults);
    // "initial": as if it isn't there, whatever is set around it.
    return [variable(key), isKey(value) ? `var(${variable(value)})` : (value ?? "initial")];
  });
}

/** "1.5em" -> 1.5 and "em" */
export function parseSize(value: string | null): { amount: number; unit: string } | null {
  const m = /^\s*(-?\d*\.?\d+)\s*([a-z%]*)\s*$/i.exec(value ?? "");
  return m ? { amount: Number(m[1]), unit: m[2] } : null;
}

/** What a slider for a size goes from and to; it reaches at least the value it has. */
export function sliderRange({ max = 48, kind }: StyleItem, size: { amount: number; unit: string } | null) {
  const relative = /^r?em$/i.test(size?.unit ?? "");
  const top = relative ? max / 16 : max;
  return {
    min: Math.min(kind === "number" ? 0.8 : 0, size?.amount ?? 0),
    max: Math.max(top, size?.amount ?? 0),
    step: relative || kind === "number" ? 0.05 : 1,
  };
}

/** A font as typed; quoted if its name needs it. */
export function fontValue(typed: string): string {
  const name = typed.trim();
  return !name || /[,"'()]/.test(name) || /^[\w-]+$/.test(name) ? name : `"${name}"`;
}
/** A single font without its quotes. */
export const fontName = (value: string | null) => (value ?? "").replace(/^"([^"]*)"$/, "$1");
