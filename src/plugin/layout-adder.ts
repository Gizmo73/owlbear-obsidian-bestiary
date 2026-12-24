// The layout editor's windows for choosing a creature to show, and an element to add.

import { FuzzySuggestModal, Modal, type App } from "obsidian";
import { creatures, newBlock } from "#statblocks/editing";
import { isBlank } from "../shared/creature";
import { FIELDS, fieldName, fieldType, type Block } from "../shared/layout-tree";

export class CreatureModal extends FuzzySuggestModal<string> {
  constructor(app: App, private pick: (name: string) => void) {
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

interface Choice {
  name: string;
  desc: string;
  make(): Block;
}

export class AddModal extends Modal {
  constructor(
    app: App,
    /** Fields the layout already shows. */
    private used: Set<string>,
    private creature: Record<string, unknown>,
    private add: (block: Block) => void,
  ) {
    super(app);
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
