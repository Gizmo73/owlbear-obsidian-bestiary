// The panel of the layout editor: what can be set for the selected element, or for the layout itself.

import { FuzzySuggestModal, Setting, getIconIds, setIcon, type App, type FuzzyMatch } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { defaultDiceRules, newBlock, styleDefaults } from "#statblocks/editing";
import type Statblocks from "#statblocks";
import type { StatblockLayout } from "#statblocks";
import { codeBox, type CodeOptions } from "./code-box";
import { checkButton, checkCallback, checkCondition, checkDice, checkDiceRule, checkElement, checkModifier, checkPattern, type Outcome } from "./layout-checks";
import { hex } from "./layout-style";
import { wouldRepeat } from "../shared/layout-scripts";
import { ABILITY_TABLE } from "../shared/layouts";
import { resolve, type Css, type Mode } from "../shared/layout-style";
import { FIELDS, isDivider, type Block } from "../shared/layout-tree";

export interface DiceRule {
  id: string;
  regex: string;
  parser: string;
  desc?: string;
}
/** What a layout has besides its blocks and colours. */
export interface LayoutOptions {
  name: string;
  columns?: number;
  columnWidth?: number;
  forceColumns?: boolean;
  /** Not there: the usual ones. */
  diceParsing?: DiceRule[];
}
export const OPTION_KEYS = ["name", "columns", "columnWidth", "forceColumns", "diceParsing"] as const;

export interface OptionsHost {
  app: App;
  statblocks: Statblocks;
  layoutId: string;
  creature(): Record<string, unknown>;
  css(): Css;
  mode: Mode;
  options(): LayoutOptions;
  /**
   * Change the block as it is now (undo replaces it), or with `null` the layout's options.
   * `merge`: undone together with changes just before with the same one, and the panel is left alone.
   * `typing`: it's a script, which isn't run at every key.
   */
  edit(id: string, change: (block: Block) => void, merge?: string | null, typing?: boolean): void;
  editLayout(change: (options: LayoutOptions) => void, merge?: string | null, typing?: boolean): void;
  /** Parts folded open or shut by the user. */
  folds: Map<string, boolean>;
  /** Goes away with the panel. */
  own(view: EditorView): void;
}

/** A part that folds; open if it's in use, until the user says otherwise. */
function fold(panel: HTMLElement, host: OptionsHost, of: string, name: string, used: boolean, desc = ""): HTMLElement {
  const key = `${of} ${name}`;
  const details = panel.createEl("details", { cls: "layout-editor-style" });
  details.open = host.folds.get(key) ?? used;
  const summary = details.createEl("summary", { text: name });
  // (A toggle event also comes when it's made open.)
  summary.addEventListener("click", () => host.folds.set(key, !details.open));
  if (desc) details.createEl("p", { cls: "setting-item-description", text: desc });
  return details;
}

const code = (parent: HTMLElement, host: OptionsHost, options: CodeOptions) => host.own(codeBox(host.app, parent, options));

function buttons(parent: HTMLElement, all: [icon: string, label: string, enabled: boolean, click: () => void][]) {
  const row = parent.createDiv("layout-editor-buttons");
  for (const [icon, label, enabled, click] of all) {
    const b = row.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
    setIcon(b, icon);
    b.disabled = !enabled;
    b.addEventListener("click", click);
  }
}
/** Up, down and remove for one of a list. */
function listButtons<T>(parent: HTMLElement, what: string, list: T[], i: number, change: (f: (list: T[]) => void) => void, least = 0) {
  const swap = (to: number) => change((l) => l.splice(to, 0, ...l.splice(i, 1)));
  buttons(parent, [
    ["arrow-up", `Move ${what} up`, i > 0, () => swap(i - 1)],
    ["arrow-down", `Move ${what} down`, i < list.length - 1, () => swap(i + 1)],
    ["trash-2", `Remove ${what}`, list.length > least, () => change((l) => l.splice(i, 1))],
  ]);
}

// ------------------------------------------------------------ the selected element

const HEADED = ["group", "inline", "traits", "spells", "text", "collapse"];
const NO_FIELDS = ["ifelse", "javascript", "layout", "action", "collapse"];

export function renderOptions(panel: HTMLElement, block: Block, host: OptionsHost) {
  const type = block.type;
  const set = (key: string, value: unknown, merge: string | null = null, typing = false) => host.edit(block.id, (b) => (b[key] = value), merge, typing);
  const text = (el: HTMLElement, name: string, key: string, desc = "", placeholder = "") =>
    new Setting(el)
      .setName(name)
      .setDesc(desc)
      .addText((t) => {
        t.setPlaceholder(placeholder).setValue(String(block[key] ?? ""));
        t.inputEl.addEventListener("input", () => set(key, t.getValue(), key));
      });
  const toggle = (el: HTMLElement, name: string, key: string, desc = "", inverse = false) =>
    new Setting(el)
      .setName(name)
      .setDesc(desc)
      .addToggle((t) => t.setValue(!!block[key] !== inverse).onChange((on) => set(key, on !== inverse)));
  const script = (el: HTMLElement, title: string, key: string, check: (code: string) => Outcome) =>
    code(el, host, { title, code: String(block[key] ?? ""), check, change: (v) => set(key, v, key, true) });
  const field = () => String(block.properties?.[0] ?? "");

  if (isDivider(block)) return;
  if (type === "abilities") renderAbilities(panel, block, host, set);
  if (type === "ifelse") renderConditions(panel, block, host);
  if (type === "javascript") {
    panel.createEl("p", { cls: "setting-item-description", text: 'Draws anything you like: build an element and return it. "monster" is the creature. For example:' });
    panel.createEl("pre", { cls: "layout-editor-example", text: 'const el = createDiv();\nel.setText(monster.name);\nreturn el;' });
    script(panel, "Script", "code", (v) => checkElement(v, host.creature(), host.statblocks));
  }
  if (type === "layout") {
    const all = host.statblocks.manager.getAllLayouts();
    new Setting(panel)
      .setName("Layout")
      .setDesc("Shows everything in that layout here. To change that, edit it itself.")
      .addDropdown((d) => {
        d.addOption("", "Choose one");
        for (const l of all) if (l.id === block.layout || !wouldRepeat(host.layoutId, l.id, all)) d.addOption(l.id, l.name);
        d.setValue(String(block.layout ?? "")).onChange((v) => set("layout", v || null));
      });
  }
  if (type === "action") {
    const commands = host.app as unknown as { commands: { listCommands(): { id: string; name: string }[] } };
    const icon = new Setting(panel).setName("Icon").setDesc(String(block.icon ?? ""));
    setIcon(icon.controlEl.createSpan("layout-editor-icon"), String(block.icon ?? ""));
    icon.addButton((b) => b.setButtonText("Choose").onClick(() => new IconModal(host.app, (v) => set("icon", v)).open()));
    const list = commands.commands.listCommands();
    const command = new Setting(panel).setName("Command").setDesc(block.action ? (list.find((c) => c.id === block.action)?.name ?? `${String(block.action)} (not there now)`) : "None");
    command.addButton((b) => b.setButtonText("Choose").onClick(() => new CommandModal(host.app, list, (id) => set("action", id)).open()));
    if (block.action) command.addExtraButton((b) => b.setIcon("x").setTooltip("No command").onClick(() => set("action", undefined)));
    const el = fold(panel, host, block.id, "Script", !!block.callback, 'Runs instead of the command, with "monster" for the creature.');
    script(el, "Script", "callback", checkButton);
  }

  if (Array.isArray(block.properties) && type !== "group" && type !== "inline" && !(type === "text" && block.text)) {
    const many = type === "heading" || type === "subheading" || type === "image";
    new Setting(panel)
      .setName(many ? "Fields" : "Field")
      .setDesc(many ? "What it shows, separated by commas." : "What it shows, as named in the statblock.")
      .addText((t) => {
        t.setValue(block.properties!.join(", "));
        const list = panel.createEl("datalist", { attr: { id: `fields-${block.id}` } });
        for (const f of new Set([...Object.keys(FIELDS), ...Object.keys(host.creature())])) list.createEl("option", { attr: { value: f } });
        if (!many) t.inputEl.setAttribute("list", list.id);
        t.inputEl.addEventListener("input", () => {
          const fields = (many ? t.getValue().split(",") : [t.getValue()]).map((v) => v.trim());
          set("properties", many ? fields.filter(Boolean) : fields, "properties");
        });
      });
  }
  if (type === "abilities") text(panel, "Saves from", "savesProperty", "The field with the saving throws.", "saves");
  if (type === "subheading") {
    new Setting(panel)
      .setName("Between the fields")
      .setDesc("A comma and a space unless you put something else, such as a single space.")
      .addText((t) => {
        t.setValue(String(block.separator ?? ""));
        t.inputEl.addEventListener("input", () => set("separator", t.getValue() || ", ", "separator"));
      });
  }
  if (type === "table") {
    new Setting(panel)
      .setName("Headers")
      .setDesc("In order, separated by commas.")
      .addText((t) => {
        t.setValue(((block.headers as string[] | undefined) ?? []).join(", "));
        t.inputEl.addEventListener("input", () => set("headers", t.getValue().split(",").map((v) => v.trim()).filter(Boolean), "headers"));
      });
    toggle(panel, "Show modifiers", "calculate", "Behind each score, as in 14 (+2).");
  }
  if (type === "property" || type === "saves") text(panel, "Label", "display");
  if (type === "text") {
    new Setting(panel)
      .setName("Text")
      .setDesc("The same for every creature. Leave empty to show the field.")
      .addTextArea((t) => {
        t.setValue(String(block.text ?? ""));
        t.inputEl.addEventListener("input", () => set("text", t.getValue(), "text"));
      });
  }
  if (HEADED.includes(type)) text(panel, "Heading", "heading", block.headingProp ? "The field the heading comes from." : "");
  if (["group", "inline", "traits", "text"].includes(type) && (block.heading || block.headingProp)) {
    toggle(panel, "Heading from a field", "headingProp", "The heading is what the creature has in the field named above.");
  }
  if (type === "traits") {
    new Setting(panel)
      .setName("Text under the heading")
      .setDesc("{{monster}} becomes the creature's name.")
      .addTextArea((t) => {
        t.setValue(String(block.subheadingText ?? ""));
        t.inputEl.addEventListener("input", () => set("subheadingText", t.getValue(), "subheadingText"));
      });
  }
  if (type === "heading") {
    new Setting(panel).setName("Size").addDropdown((d) => {
      for (let n = 1; n <= 6; n++) d.addOption(String(n), n === 1 ? "1 (largest)" : String(n));
      d.setValue(String(block.size ?? 1)).onChange((v) => set("size", Number(v)));
    });
  }
  if (type === "collapse") {
    toggle(panel, "Open to start with", "open");
    toggle(panel, "Line after it", "hasRule");
  }
  if (NO_FIELDS.includes(type)) return;

  toggle(panel, "Hide when empty", "conditioned", "Leave it out for creatures that don't have it.");
  if ((type === "property" || type === "text") && !block.conditioned) text(panel, "Show when empty", "fallback", "Instead of a dash.", "-");
  toggle(panel, "Line after it", "hasRule");

  if (type === "group" || type === "inline") {
    text(fold(panel, host, block.id, "Advanced", !!block.cls), "CSS class", "cls", "For your own CSS snippets; everything in it gets this class.");
    return;
  }
  if (type === "property" || type === "traits" || type === "saves" || block.callback) {
    const what = {
      property: 'Return the text to show instead of the field. "monster" is the creature, as in: return monster.cr + " (" + monster.cr_role + ")"',
      saves: 'Runs for each one, in "property". Return what to show instead, as in: return { perception: 5 }',
    }[type] ?? 'Runs for each one, in "property". Return the text to show instead, as in: return property.desc + " (" + monster.name + ")"';
    const el = fold(panel, host, block.id, "Script", !!block.callback, what);
    if (block.diceCallback) el.createEl("p", { cls: "setting-item-description", text: "The script under Dice comes after this one, and what it returns replaces this." });
    script(el, "Script", "callback", (v) => checkCallback(v, host.creature(), type, field()));
  }
  if (type === "table") {
    const el = fold(panel, host, block.id, "Modifier", !!block.modifier, 'How to work it out, from "stat" and "monster", as in: Math.floor((stat - 10) / 2)');
    script(el, "Modifier", "modifier", (v) => checkModifier(v, host.creature(), field()));
  }
  if (["property", "traits", "saves", "spells", "text", "table"].includes(type)) {
    const on = !!block.dice || !!block.diceCallback;
    const el = fold(panel, host, block.id, "Dice", on, host.statblocks.canUseDiceRoller ? "" : "Needs the Dice Roller plugin, and dice switched on in the Statblocks settings. Without them it's shown as text.");
    toggle(el, "Find dice in the text", "dice", "By the layout's dice rules: click an empty part of the statblock for those.");
    if (block.dice) text(el, "Roll another field", "diceProperty", "Roll what's in this field instead, such as hit_dice for HP.");
    el.createEl("p", { cls: "setting-item-description", text: 'Or a script that returns the parts, with { text: "2d6 + 1" } for a roll, as in: return ["Lasts ", { text: "1d4" }, " rounds"]' });
    script(el, "Dice script", "diceCallback", (v) => checkDice(v, host.creature(), field()));
  }
  if (["property", "traits", "saves", "table"].includes(type)) {
    toggle(fold(panel, host, block.id, "Advanced", !!block.doNotAddClass), "Field as CSS class", "doNotAddClass", "Switch off if it clashes with a class of your theme.", true);
  }
}

function renderConditions(panel: HTMLElement, block: Block, host: OptionsHost) {
  type Conditions = NonNullable<Block["conditions"]>;
  const conditions = block.conditions ?? [];
  const change = (f: (list: Conditions) => void) => host.edit(block.id, (b) => f((b.conditions ??= [])));
  panel.createEl("p", { cls: "setting-item-description", text: 'Shows the first part whose script returns true; "monster" is the creature. For example:' });
  panel.createEl("pre", { cls: "layout-editor-example", text: "return monster.legendary_actions?.length > 0" });
  const empty = () => ({ condition: "", nested: [newBlock("group")] });
  for (const [i, { condition }] of conditions.entries()) {
    const last = i === conditions.length - 1;
    const part = panel.createDiv("layout-editor-part");
    part.createEl("h5", { text: i > 0 && last && !condition ? "Otherwise" : `${i ? "Else, only if" : "Only if"}` });
    listButtons(part, `condition ${i + 1}`, conditions, i, change, 1);
    code(part, host, {
      title: `Condition ${i + 1}`,
      code: condition ?? "",
      check: (v) => checkCondition(v, host.creature(), host.statblocks, last),
      change: (v) => host.edit(block.id, (b) => b.conditions?.[i] && (b.conditions[i].condition = v), `condition ${i}`, true),
    });
  }
  const otherwise = conditions.length > 0 && !conditions.at(-1)!.condition;
  const add = new Setting(panel).addButton((b) =>
    // "Otherwise" stays last.
    b.setButtonText("Add condition").onClick(() => change((list) => list.splice(otherwise && list.length > 1 ? list.length - 1 : list.length, 0, empty()))),
  );
  if (!otherwise) add.addButton((b) => b.setButtonText('Add "otherwise"').onClick(() => change((list) => list.push(empty()))));
}

/** The ability table has colours and sizes of its own. */
function renderAbilities(panel: HTMLElement, block: Block, host: OptionsHost, set: (key: string, value: unknown, merge?: string | null) => void) {
  new Setting(panel).setHeading().setName("Colours");
  for (const [key, name] of [["labelColor", "Ability names"], ["headerColor", "Headers"], ["textColor", "Numbers"], ["modifierColor", "Behind modifiers"], ["saveColor", "Behind saves"]]) {
    const row = new Setting(panel).setName(name).setDesc(block[key] ? "" : key === "modifierColor" || key === "saveColor" ? "None" : "From the layout");
    const input = row.controlEl.createEl("input", { type: "color", attr: { "aria-label": name } });
    input.value = /^#[\da-f]{6}$/i.test(String(block[key])) ? String(block[key]) : hex(resolve(host.css(), { labelColor: "ruleColor", modifierColor: "backgroundColor", saveColor: "backgroundColor" }[key] ?? "primaryColor", host.mode, styleDefaults));
    input.addEventListener("input", () => {
      set(key, input.value, key);
      row.setDesc("");
    });
    row.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip(`Reset: ${name}`).onClick(() => set(key, undefined)));
  }
  new Setting(panel).setHeading().setName("Size and spacing");
  const sizes = [["labelSize", "Ability names", 0.5, 2, 0.05], ["headerSize", "Headers", 0.3, 2, 0.05], ["textSize", "Numbers", 0.5, 2, 0.05], ["gap", "Between cells", 0, 15, 1], ["padding", "Inside cells", 0, 15, 1]] as const;
  for (const [key, name, min, max, by] of sizes) {
    const input = new Setting(panel).setName(name).controlEl.createEl("input", { type: "range", attr: { min, max, step: by, "aria-label": name } });
    input.value = String(block[key] ?? ABILITY_TABLE[key]);
    input.addEventListener("input", () => set(key, Number(input.value), key));
  }
}

// ------------------------------------------------------------ the layout itself

/** Why a layout can't have this name; null if it can. */
export function nameProblem(name: string, id: string, layouts: StatblockLayout[]): string | null {
  if (!name.trim()) return "A layout needs a name.";
  return layouts.some((l) => l.id !== id && l.name === name) ? "Another layout has this name." : null;
}

export function renderLayoutOptions(panel: HTMLElement, host: OptionsHost) {
  const options = host.options();
  const saved = host.statblocks.manager.getLayout(host.layoutId)?.name;
  const layouts = host.statblocks.manager.getAllLayouts();
  const naming = new Setting(panel).setName("Name");
  const describe = (name: string) => {
    const problem = nameProblem(name, host.layoutId, layouts);
    naming.setDesc(problem ?? (name === saved ? "" : `Notes with "layout: ${saved}" need the new name too.`));
    naming.descEl.toggleClass("mod-warning", !!problem);
  };
  naming.addText((t) => {
    t.setValue(options.name);
    t.inputEl.addEventListener("input", () => {
      host.editLayout((o) => (o.name = t.getValue()), "name");
      describe(t.getValue());
    });
  });
  describe(options.name);

  const number = (el: HTMLElement, name: string, key: "columns" | "columnWidth", desc: string, usual: number) =>
    new Setting(el)
      .setName(name)
      .setDesc(desc)
      .addText((t) => {
        t.inputEl.type = "number";
        t.inputEl.min = "1";
        t.setPlaceholder(String(usual)).setValue(options[key] ? String(options[key]) : "");
        t.inputEl.addEventListener("input", () => {
          const value = Math.round(Number(t.getValue()));
          host.editLayout((o) => {
            if (value > 0) o[key] = value;
            else delete o[key];
          }, key);
        });
      });
  const columns = fold(panel, host, "", "Columns", true, "Preview real columns, above, shows how they come out. A note can have its own.");
  number(columns, "At most", "columns", "", 2);
  number(columns, "Width", "columnWidth", "In pixels. As many columns as fit are used.", 400);
  new Setting(columns)
    .setName("Always this many")
    .setDesc("Even if they don't fit.")
    .addToggle((t) => t.setValue(!!options.forceColumns).onChange((on) => host.editLayout((o) => (o.forceColumns = on))));

  renderDiceRules(panel, host, options.diceParsing);

  const help = panel.createEl("ul", { cls: "layout-editor-help" });
  for (const text of [
    "Click something on the statblock to change it, or press + under it to add to the end",
    "Drag the selected element, or use Alt+arrow keys, to move it",
    "Delete removes it",
    "Ctrl/Cmd+Z undoes, Ctrl/Cmd+S saves",
  ]) help.createEl("li", { text });
}

function renderDiceRules(panel: HTMLElement, host: OptionsHost, rules: DiceRule[] | undefined) {
  const el = fold(panel, host, "", "Dice rules", false, "How rolls are found in elements with Find dice in the text on. The first rule that fits is used.");
  if (!host.statblocks.canUseDiceRoller) el.createEl("p", { cls: "setting-item-description", text: "Needs the Dice Roller plugin, and dice switched on in the Statblocks settings." });
  const change = (f: (list: DiceRule[]) => void) => host.editLayout((o) => f((o.diceParsing ??= [])));
  const usual = () => defaultDiceRules();
  if (!rules) {
    new Setting(el).setName("The usual rules").setDesc(`Finds ${usual().map((r) => `"${r.desc}"`).join(", ")}.`).addButton((b) => b.setButtonText("Change").onClick(() => host.editLayout((o) => (o.diceParsing = usual()))));
    return;
  }
  if (!rules.length) el.createEl("p", { text: "None, so no rolls are found." });
  for (const [i, rule] of rules.entries()) {
    const part = el.createDiv("layout-editor-part");
    part.createEl("h5", { text: `Rule ${i + 1}` });
    listButtons(part, `rule ${i + 1}`, rules, i, change);
    const now = () => host.options().diceParsing?.[i] ?? rule;
    const outcome = createDiv("layout-editor-outcome");
    const show = () => {
      const { ok, text } = checkPattern(now().regex, now().desc ?? "");
      outcome.setText(text);
      outcome.toggleClass("is-error", ok === false);
      outcome.toggleClass("is-good", ok === true);
    };
    for (const [key, name, desc] of [["desc", "Example", "Text it should find."], ["regex", "Pattern", "A regular expression."]] as const) {
      new Setting(part).setName(name).setDesc(desc).addText((t) => {
        t.setValue(rule[key] ?? "");
        t.inputEl.addEventListener("input", () => {
          host.editLayout((o) => o.diceParsing?.[i] && (o.diceParsing[i][key] = t.getValue()), `rule ${i} ${key}`, true);
          show();
        });
      });
    }
    part.append(outcome);
    show();
    part.createEl("p", { cls: "setting-item-description", text: 'Return the roll, as in { text: "1d20 + 5", original }. "original" is the text found, "matches" its parts, "monster" the creature.' });
    code(part, host, {
      title: `Rule ${i + 1}`,
      code: rule.parser,
      check: (v) => checkDiceRule(v, host.creature(), now().regex, now().desc ?? ""),
      change: (v) => host.editLayout((o) => o.diceParsing?.[i] && (o.diceParsing[i].parser = v), `rule ${i}`, true),
    });
  }
  new Setting(el)
    .addButton((b) => b.setButtonText("Add rule").onClick(() => change((list) => list.push({ id: newBlock("group").id, regex: "", parser: "", desc: "" }))))
    .addButton((b) => b.setButtonText("Use the usual rules").onClick(() => host.editLayout((o) => delete o.diceParsing)));
}

// ------------------------------------------------------------ pickers

class CommandModal extends FuzzySuggestModal<{ id: string; name: string }> {
  constructor(app: App, private all: { id: string; name: string }[], private pick: (id: string) => void) {
    super(app);
    this.setPlaceholder("Command the button runs");
  }
  getItems() {
    return this.all;
  }
  getItemText(command: { name: string }) {
    return command.name;
  }
  onChooseItem(command: { id: string }) {
    this.pick(command.id);
  }
}

class IconModal extends FuzzySuggestModal<string> {
  constructor(app: App, private pick: (icon: string) => void) {
    super(app);
    this.setPlaceholder("Icon of the button");
  }
  getItems() {
    return getIconIds().map((id) => id.replace(/^lucide-/, ""));
  }
  getItemText(icon: string) {
    return icon;
  }
  renderSuggestion(match: FuzzyMatch<string>, el: HTMLElement) {
    el.addClass("layout-editor-icon-choice");
    setIcon(el.createSpan(), match.item);
    el.createSpan({ text: match.item });
  }
  onChooseItem(icon: string) {
    this.pick(icon);
  }
}

