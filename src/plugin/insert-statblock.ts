// The command that puts a statblock where the cursor is: a creature from the bestiary, or a blank one.

import { FuzzySuggestModal, Notice, type Editor, type Plugin, type TFile } from "obsidian";
import { yamlText } from "../shared/encounter-text";

const BLANK = "Blank statblock, to fill in";
const QUOTE = /^(?:\s*>\s?)*/;
const FENCE = /^(?:\s*>\s?)*\s*(`{3,}|~{3,})/;

/** The fields to fill in. Others are added by typing their name. */
const blank = (name: string) => `name: ${yamlText(name)}
size: Medium
type: 
alignment:
cr:
cr_role:
environment:
ac:
hp:
hit_dice:
speed: 30ft
stats: [10, 10, 10, 10, 10, 10]
saves:
skillprof:
senses:
languages:
traits:
actions:`;

function inCodeBlock(editor: Editor, line: number) {
  let fence = "";
  for (let i = 0; i <= line; i++) {
    const mark = FENCE.exec(editor.getLine(i))?.[1];
    if (!mark) continue;
    if (!fence) fence = mark;
    else if (mark.startsWith(fence)) {
      if (i === line) return true; // on its last line
      fence = "";
    }
  }
  return !!fence;
}

class StatblockModal extends FuzzySuggestModal<string> {
  constructor(
    plugin: Plugin,
    private choose: (name: string) => void,
  ) {
    super(plugin.app);
    this.setPlaceholder("Creature to show, or a blank statblock");
  }
  getItems() {
    return [BLANK, ...(window.FantasyStatblocks?.getBestiaryNames() ?? [])];
  }
  getItemText(name: string) {
    return name;
  }
  onChooseItem(name: string) {
    this.choose(name);
  }
}

function insert(editor: Editor, body: string) {
  const { line } = editor.getCursor();
  const text = editor.getLine(line);
  const quote = QUOTE.exec(text)![0]; // in a callout it stays in there
  const block = ["```statblock", ...body.split("\n"), "```"].map((l) => quote + l);
  const empty = !text.slice(quote.length).trim();
  // On an empty line it takes its place, otherwise it goes below.
  if (empty) editor.replaceRange(block.join("\n"), { line, ch: 0 }, { line, ch: text.length });
  else editor.replaceRange(`\n${block.join("\n")}`, { line, ch: text.length });
  const first = empty ? line : line + 1;
  const type = block.findIndex((l) => l.endsWith("type: "));
  const at = first + (type < 0 ? block.length - 1 : type);
  editor.setCursor({ line: at, ch: editor.getLine(at).length });
  editor.focus();
}

export function registerInsertStatblock(plugin: Plugin) {
  const add = (editor: Editor, file: TFile, name: string) => {
    if (name !== BLANK) return insert(editor, `creature: ${yamlText(name)}`);
    insert(editor, blank(file.basename));
    const properties = plugin.app.metadataCache.getFileCache(file)?.frontmatter;
    if (properties && "statblock" in properties && properties.statblock !== "inline") {
      new Notice(`This note is left out of your bestiary by its property “statblock”. Set it to “inline” to have this creature in there.`, 8000);
    }
  };
  plugin.addCommand({
    id: "insert-statblock",
    name: "Add statblock at cursor",
    editorCheckCallback: (checking, editor, view) => {
      const { file } = view;
      if (!file || inCodeBlock(editor, editor.getCursor().line)) return false;
      if (!checking) new StatblockModal(plugin, (name) => add(editor, file, name)).open();
      return true;
    },
  });
}
