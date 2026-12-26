// `encounter` code blocks (Initiative Tracker's syntax) with a "Send to Owlbear" button,
// and a command that sends the block under the cursor (works even while Initiative
// Tracker still owns the code block).

import { MarkdownRenderChild, MarkdownView, Notice, parseYaml, type Editor, type MarkdownPostProcessorContext } from "obsidian";
import { crText, parseBudgets, rate } from "../shared/difficulty";
import { parseEncounterBlock, type CreatureSpec, type StagedEncounter } from "../shared/encounter";
import { attend, crew, isAbsent, toLevel, type Attendance } from "../shared/levels";
import { EncounterBuilder } from "./encounter-builder";
import type OwlbearBestiaryBridge from "./main";

interface BlockInfo {
  encounter: StagedEncounter;
  who: Attendance;
  parsedOk: boolean;
  /** What it's called without a `name:`. */
  unnamed: string;
}

/** Lines inside callouts / quotes start with "> " (possibly nested). */
const QUOTE = /^(?:\s*>\s?)*/;
const OPEN = /^(?:\s*>\s?)*\s*```encounter\b/;
const FENCE = /^(?:\s*>\s?)*\s*```/;
const CLOSE = /^(?:\s*>\s?)*\s*```\s*$/;

function basename(path: string) {
  return path.split("/").pop()?.replace(/\.md$/, "") ?? path;
}

export const blockId = (path: string, name: string) => `block:${path}::${name}`;

/**
 * Name and stable id for a block: its `name:`, else "Note › Heading". Several unnamed
 * blocks under one heading get "(2)", "(3)", so each keeps its own entry in Owlbear's list.
 */
function describe(
  plugin: OwlbearBestiaryBridge,
  source: string,
  path: string,
  text: string | undefined,
  lineStart: number | undefined,
): BlockInfo {
  let data: unknown = {};
  let parsedOk = true;
  try {
    data = parseYaml(source) ?? {};
  } catch {
    parsedOk = false;
  }
  const block = parseEncounterBlock(data);
  const headings = plugin.app.metadataCache.getCache(path)?.headings ?? [];
  const line = lineStart ?? Number.MAX_SAFE_INTEGER;
  const above = headings.filter((h) => h.position.start.line < line);
  const heading = above.length ? above[above.length - 1].heading : undefined;

  let ordinal = 1;
  if (text !== undefined && lineStart !== undefined) {
    const lines = text.split("\n");
    const from = heading ? above[above.length - 1].position.start.line : 0;
    for (let i = from; i < lineStart; i++) if (OPEN.test(lines[i])) ordinal++;
  }
  const label = [basename(path), heading].filter(Boolean).join(" › ");
  const unnamed = ordinal > 1 ? `${label} (${ordinal})` : label;
  const name = block.name ?? unnamed;
  return {
    parsedOk,
    unnamed,
    who: { present: block.present, absent: block.absent },
    encounter: {
      id: blockId(path, name),
      name,
      from: basename(path),
      party: block.party,
      creatures: block.creatures,
      addedAt: Date.now(),
    },
  };
}

async function send(plugin: OwlbearBestiaryBridge, encounter: StagedEncounter) {
  if (!encounter.creatures.length) {
    new Notice("This encounter has no creatures to send.");
    return false;
  }
  const updating = !!plugin.staged(encounter.id);
  await plugin.stageEncounter({ ...encounter, addedAt: Date.now() });
  new Notice(
    `${updating ? "Updated" : "Sent"} “${encounter.name}” ${updating ? "in" : "to"} Owlbear's encounter list` +
      (plugin.connected ? "." : ". It'll be there when Owlbear connects."),
  );
  return true;
}

/** The party an encounter is for: the one it names, else the one chosen last, else the only one. */
export function partyFor({ settings }: OwlbearBestiaryBridge, named: string | undefined) {
  const wanted = named ?? settings.encounterParty;
  return settings.parties.find((p) => p.name === wanted) ?? (named || settings.parties.length > 1 ? undefined : settings.parties[0]);
}

/** How hard it is for its party, or what's missing to say so. `setWho`: who's there can be changed. */
export function drawDifficulty(
  plugin: OwlbearBestiaryBridge,
  el: HTMLElement,
  encounter: { party?: string; creatures: CreatureSpec[] } & Attendance,
  setWho?: (who: Attendance) => void,
) {
  const { settings } = plugin;
  el.empty();
  const budgets = parseBudgets(settings.budgets);
  if (!budgets) return; // not in use
  const line = el.createDiv({ cls: "obb-difficulty" });
  const note = (text: string) => el.createDiv({ cls: "obb-encounter-note", text });
  if (typeof budgets === "string") {
    line.remove();
    note(`Encounter budgets in the settings: ${budgets}`);
    return;
  }

  const party = partyFor(plugin, encounter.party);
  const who = el.createDiv({ cls: "obb-actions obb-encounter-note" });
  if (encounter.party) {
    if (!party) who.createSpan({ text: `There's no party called “${encounter.party}”, so no difficulty.` });
  } else if (settings.parties.length > 1) {
    const select = who.createEl("select", { cls: "dropdown" });
    if (!party) select.createEl("option", { text: "Choose a party…" }).value = "";
    for (const { name } of settings.parties) {
      const option = select.createEl("option", { text: name });
      option.value = name;
      option.selected = name === party?.name;
    }
    select.addEventListener("change", () => {
      settings.encounterParty = select.value;
      void plugin.saveForEncounters();
    });
  }
  if (!party) return;
  const levelOf = (name: string) => plugin.levelOf(name).level;
  const { players, level, lowest, highest, without } = crew(party, encounter, levelOf);
  const all = party.members.length;
  if (setWho && all) {
    const members = el.createDiv({ cls: "obb-who" });
    for (const name of party.members) {
      const label = members.createEl("label");
      const box = label.createEl("input", { type: "checkbox" });
      box.setAttribute("aria-label", name);
      box.checked = !isAbsent(name, encounter);
      box.addEventListener("change", () => setWho(attend(encounter, name, box.checked)));
      label.createSpan({ text: name });
      const own = levelOf(name) ?? party.level;
      if (own) label.createSpan({ cls: "obb-encounter-note", text: String(own) });
    }
  }
  const missing = party.members.filter((name) => isAbsent(name, encounter));
  const range = lowest !== highest ? ` (${lowest} to ${highest})` : "";
  // One field sets the level of everyone who has none of their own.
  const some = without.length > 0 && without.length < all - missing.length;
  const shown = without.length && !some ? "" : ` ${level ?? "unknown"}${range}`;
  who.createSpan({ text: `${players}${players < all ? ` of ${all}` : ""} players, level${all ? shown : ""}` });
  if (without.length || !all) {
    if (some) who.createSpan({ text: `· Level of ${without.join(", ")}` });
    const field = who.createEl("input", { cls: "obb-level" });
    field.type = "number";
    field.min = "1";
    field.max = "20";
    field.value = String(party.level ?? "");
    field.setAttribute("aria-label", some ? `Level of ${without.join(", ")}` : `Level of ${party.name}`);
    field.addEventListener("change", () => {
      party.level = toLevel(field.value);
      void plugin.saveParties();
    });
  }
  if (missing.length && !setWho) who.createSpan({ text: `· Without ${missing.join(", ")}` });
  if (!level) {
    who.createSpan({ text: "Fill in their level to see the difficulty." });
    return;
  }

  if (!window.FantasyStatblocks?.isResolved()) {
    note("Reading the bestiary…");
    return;
  }

  if (!encounter.creatures.length) return;
  const rating = rate(encounter.creatures, { players, level }, budgets, (name) => plugin.creature(name));
  if (!rating) {
    note(players ? `The encounter budgets have no row for level ${level}.` : all ? "Nobody is there." : `${party.name} has no members.`);
    return;
  }
  if (rating.unknown.length) note(`Not counted, as they have no CR in the bestiary: ${rating.unknown.join(", ")}`);
  if (!rating.spent && rating.unknown.length) return;
  const label = rating.overCap ? "Over the CR cap" : rating.difficulty;
  line.createSpan({ cls: `obb-rating is-${rating.overCap ? "extreme" : rating.difficulty.toLowerCase()}`, text: label });
  line.createSpan({ text: `CR ${crText(rating.spent)}${rating.budget ? "" : ", solo"}` });
  if (rating.hint) line.createSpan({ cls: "obb-encounter-note", text: rating.hint });
  if (rating.budget) {
    const { easy, standard, hard } = rating.budget;
    line.createSpan({ cls: "obb-encounter-note", text: `Easy ${crText(easy)} · Standard ${crText(standard)} · Hard ${crText(hard)}` });
  }
  for (const warning of rating.warnings) el.createDiv({ cls: "obb-encounter-warning", text: warning });
}

/** What Owlbear has isn't what the block says any more. */
const changedSince = (sent: StagedEncounter, now: StagedEncounter) =>
  JSON.stringify([sent.party ?? "", sent.creatures]) !== JSON.stringify([now.party ?? "", now.creatures]);

class EncounterBlock extends MarkdownRenderChild {
  constructor(
    el: HTMLElement,
    private plugin: OwlbearBestiaryBridge,
    private redraw: () => void,
  ) {
    super(el);
  }
  onload() {
    this.plugin.encounterRedraws.add(this.redraw);
  }
  onunload() {
    this.plugin.encounterRedraws.delete(this.redraw);
  }
}

function render(plugin: OwlbearBestiaryBridge, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) {
  const section = ctx.getSectionInfo(el);
  const { encounter, who, parsedOk, unnamed } = describe(plugin, source, ctx.sourcePath, section?.text, section?.lineStart);
  el.empty();
  const box = el.createDiv({ cls: "obb-encounter" });
  const head = box.createDiv({ cls: "obb-encounter-head" });
  head.createSpan({ cls: "obb-encounter-title", text: encounter.name });
  if (encounter.party) head.createSpan({ cls: "obb-encounter-party", text: `Party: ${encounter.party}` });

  if (!parsedOk) box.createDiv({ cls: "obb-encounter-note", text: "This encounter block isn't valid YAML." });
  const list = box.createEl("ul", { cls: "obb-creatures" });
  const drawList = () => {
    list.empty();
    for (const c of encounter.creatures) {
      const li = list.createEl("li");
      if (c.count > 1) li.createSpan({ cls: "obb-count", text: `${c.count} ×` });
      const known = plugin.bestiaryName(c.name);
      if (known) {
        const a = li.createEl("a", { text: c.name, href: "#", title: "Show in the Creature pane" });
        a.addEventListener("click", (e) => {
          e.preventDefault();
          void plugin.showCreature(known);
        });
      } else {
        li.createSpan({ cls: "obb-unknown", text: c.name, title: "Not in your bestiary: it will be placed as an unlinked token" });
      }
      const extras = [c.hp !== undefined ? `HP ${c.hp}` : "", c.ac !== undefined ? `AC ${c.ac}` : "", c.ally ? "ally" : ""].filter(Boolean);
      if (extras.length) li.createSpan({ cls: "obb-encounter-note", text: ` (${extras.join(", ")})` });
    }
  };
  drawList();
  if (!encounter.creatures.length) box.createDiv({ cls: "obb-encounter-note", text: "No creatures yet." });

  const difficulty = box.createDiv();
  if (encounter.creatures.length) {
    const shown = { ...encounter, ...who };
    drawDifficulty(plugin, difficulty, shown);
    const redraw = () => {
      drawList();
      drawDifficulty(plugin, difficulty, shown);
    };
    ctx.addChild(new EncounterBlock(el, plugin, redraw));
  }

  const actions = box.createDiv({ cls: "obb-actions" });
  const draw = () => {
    actions.empty();
    const sent = plugin.staged(encounter.id);
    if (sent) {
      if (changedSince(sent, encounter)) actions.createSpan({ cls: "obb-encounter-warning", text: "Changed since it was sent" });
      else actions.createSpan({ cls: "obb-sent", text: "✓ In Owlbear's list" });
      actions.createEl("button", { text: "Update" }).addEventListener("click", async () => {
        await send(plugin, encounter);
        draw();
      });
      actions.createEl("button", { text: "Remove" }).addEventListener("click", async () => {
        await plugin.removeEncounter(encounter.id);
        draw();
      });
    } else {
      const b = actions.createEl("button", { text: "Send to Owlbear", cls: "mod-cta" });
      b.disabled = !encounter.creatures.length;
      b.addEventListener("click", async () => {
        if (await send(plugin, encounter)) draw();
      });
    }
    actions.createEl("button", { text: "Edit" }).addEventListener("click", () => {
      const now = ctx.getSectionInfo(el); // it may have moved since it was drawn
      EncounterBuilder.open(plugin, { path: ctx.sourcePath, source, unnamed, near: now && { from: now.lineStart, to: now.lineEnd } });
    });
  };
  draw();
}

/** The `encounter` block containing the cursor, if any. */
function blockAtCursor(editor: Editor): { source: string; lineStart: number } | null {
  const cursor = editor.getCursor().line;
  let start = -1;
  for (let i = cursor; i >= 0; i--) {
    const line = editor.getLine(i);
    if (OPEN.test(line)) {
      start = i;
      break;
    }
    if (i !== cursor && FENCE.test(line)) return null;
  }
  if (start === -1) return null;
  let end = -1;
  for (let i = start + 1; i < editor.lineCount(); i++) {
    if (CLOSE.test(editor.getLine(i))) {
      end = i;
      break;
    }
  }
  if (end === -1 || cursor > end) return null;
  const lines: string[] = [];
  for (let i = start + 1; i < end; i++) lines.push(editor.getLine(i).replace(QUOTE, ""));
  return { source: lines.join("\n"), lineStart: start };
}

export function registerEncounters(plugin: OwlbearBestiaryBridge) {
  // Only one plugin can draw a code block language; leave it to Initiative Tracker while it's on.
  if (!plugin.initiativeTrackerEnabled) {
    try {
      plugin.registerMarkdownCodeBlockProcessor("encounter", (source, el, ctx) => render(plugin, source, el, ctx));
      plugin.encounterBlocks = true;
    } catch (err) {
      console.warn("[owlbear-bestiary-bridge] couldn't take over encounter blocks", err);
    }
  }

  plugin.addCommand({
    id: "send-encounter-under-cursor",
    name: "Send encounter under cursor to Owlbear",
    editorCheckCallback: (checking, editor, view) => {
      const block = blockAtCursor(editor);
      const file = view.file ?? plugin.app.workspace.getActiveViewOfType(MarkdownView)?.file;
      if (!block || !file) return false;
      if (!checking) {
        const { encounter } = describe(plugin, block.source, file.path, editor.getValue(), block.lineStart);
        void send(plugin, encounter);
      }
      return true;
    },
  });

  plugin.addCommand({
    id: "edit-encounter-under-cursor",
    name: "Edit encounter under cursor",
    editorCheckCallback: (checking, editor, view) => {
      const block = blockAtCursor(editor);
      if (!block || !view.file) return false;
      const about = () => describe(plugin, block.source, view.file!.path, editor.getValue(), block.lineStart);
      if (!checking) EncounterBuilder.open(plugin, { path: view.file.path, source: block.source, unnamed: about().unnamed, near: { from: block.lineStart, to: block.lineStart } });
      return true;
    },
  });
  plugin.addCommand({
    id: "new-encounter",
    name: "New encounter at cursor",
    editorCheckCallback: (checking, editor, view) => {
      if (!view.file || blockAtCursor(editor)) return false;
      if (checking) return true;
      const at = editor.getCursor().line;
      const line = editor.getLine(at);
      // On a line of its own, below this one if there's something on it.
      const block = "```encounter\ncreatures:\n```\n";
      const from = line.trim() ? at + 1 : at;
      if (line.trim()) editor.replaceRange(`\n${block.trimEnd()}`, { line: at, ch: line.length });
      else editor.replaceRange(block, { line: at, ch: 0 }, { line: at, ch: line.length });
      const { unnamed } = describe(plugin, "creatures:", view.file.path, editor.getValue(), from);
      EncounterBuilder.open(plugin, { path: view.file.path, source: "creatures:", unnamed, near: { from, to: from }, fresh: true });
      return true;
    },
  });
}
