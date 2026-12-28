// Adding creatures: from the search box, or from a sent encounter. On the Map tab they arrive as
// hidden, linked tokens; on the Theatre tab they go into the list.

import OBR from "@owlbear-rodeo/sdk";
import { type CreatureSpec, type StagedEncounter, encounterFromTokens, summarize } from "../../shared/encounter";
import { BestiarySearch } from "../../shared/search";
import { describeError } from "../assets";
import { esc, loadIndex, readCombat, readCreature } from "../common";
import { describeInsert, insertCreatures, listCreatures } from "../insert";
import { channel } from "./bus";
import { changeTheatre } from "./combat";
import { ICON } from "./icons";
import { choose } from "./party";
import { section } from "./section";
import { findParty, render, ui } from "./store";
import { artOf, creatureTarget, remember, severalButton, tokenList, tokenRow } from "./tokens";

/** One search index per bestiary version, shared by everything on this page. */
let cached: { version: string; search: BestiarySearch } | null = null;
export function bestiarySearch(): BestiarySearch | null {
  const index = loadIndex();
  if (!index) return null;
  if (cached?.version !== index.version) cached = { version: index.version, search: new BestiarySearch(index.creatures) };
  return cached.search;
}

/** The creature whose name is exactly what was typed (any case), if there is one. */
export const exactCreature = (name: string) => loadIndex()?.creatures.find((c) => c.name.toLowerCase() === name.trim().toLowerCase()) ?? null;

export const searchBestiary = (query: string) => bestiarySearch()?.search(query, 6) ?? [];

function addToTheatre(specs: CreatureSpec[]) {
  const { theatre, unknown } = listCreatures(ui.theatre, specs, bestiarySearch());
  ui.encounterNotice = unknown.length ? `Not in your bestiary: ${unknown.join(", ")}.` : "";
  void changeTheatre(theatre);
}

/** Creatures onto the map: hidden, linked, numbered, and held out of the turn order until revealed. */
async function addToMap(specs: CreatureSpec[]) {
  ui.insertingEncounter = true;
  ui.encounterNotice = "";
  render();
  try {
    const result = await insertCreatures(specs, {
      search: bestiarySearch(),
      art: artOf("creature"),
      saveArt: (art) => remember("creature", art),
      hidden: true,
    });
    ui.encounterNotice = describeInsert(result, true, false);
    ui.sceneState = readCombat(await OBR.scene.getMetadata()); // insert just held the new tokens
    ui.state = ui.sceneState;
  } catch (err) {
    ui.encounterNotice = `Couldn't add them: ${describeError(err)}`;
  } finally {
    ui.insertingEncounter = false;
    render();
  }
}

/** The "Add creature" box: one creature, `count` times, to the map or the list. */
export async function addCreature(name: string, count: number) {
  if (ui.insertingEncounter) return;
  const known = exactCreature(name);
  if (!known) return;
  const specs = [{ name: known.name, count }];
  if (ui.theatre.active) addToTheatre(specs);
  else await addToMap(specs);
}

export function currentEncounter(): StagedEncounter | undefined {
  const list = ui.encounters?.encounters ?? [];
  return list.find((e) => e.id === ui.encounterId) ?? list[0];
}

/** The chosen encounter's creatures, onto the map or into the list. */
export async function insertEncounter() {
  const encounter = currentEncounter();
  if (!encounter || ui.insertingEncounter) return;
  if (ui.theatre.active) addToTheatre(encounter.creatures);
  else await addToMap(encounter.creatures);
  if (encounter.party && findParty(encounter.party) && ui.state.party !== encounter.party) await choose(encounter.party);
}

/** The token of the creature typed in the "Add creature" box, once it's a whole name. The list needs none. */
export function addTokenHtml(): string {
  const known = ui.theatre.active ? null : exactCreature(ui.addName);
  return known ? tokenRow(creatureTarget(known.name), esc(known.name)) : "";
}

/** Search box and count for adding a creature straight from the bestiary. */
export function addCreatureHtml(): string {
  const body = loadIndex()
    ? `<div class="bar">
      <input id="add-search" type="text" list="add-matches" placeholder="Search your bestiary" value="${esc(ui.addName)}" autocomplete="off" aria-label="Creature to add">
      <datalist id="add-matches"></datalist>
      <input id="add-count" type="number" min="1" max="50" value="${esc(ui.addCount)}" aria-label="How many">
      <button id="add-go" type="button" ${ui.insertingEncounter ? "disabled" : ""} title="${ui.theatre.active ? "Add to the list" : "Put on the map, hidden, linked and held out of the turn order"}">Add</button>
    </div><div id="add-token">${addTokenHtml()}</div>`
    : `<p class="help">Connect to Obsidian to search your bestiary, or send an encounter from Obsidian.</p>`;
  return section("add", "Add creature", ui.theatre.active ? "to the list" : "to the map", body);
}

/** Each creature in the encounter, with how many and its token. */
function encounterTokensHtml(encounter: StagedEncounter): string {
  const counts = new Map<string, number>();
  for (const c of encounter.creatures) {
    const { name } = creatureTarget(c.name);
    counts.set(name, (counts.get(name) ?? 0) + c.count);
  }
  const targets = [...counts.keys()].map((name) => ({ kind: "creature" as const, name }));
  const rows = tokenList("encounter", targets, (t) => esc(summarize([{ name: t.name, count: counts.get(t.name)! }])));
  return targets.length > 1 ? `${rows}<div class="bar">${severalButton("encounter")}</div>` : rows;
}

export function encounterHtml(): string {
  const mode = ui.theatre.active;
  if (ui.status?.state === "connected" && (ui.status.protocol ?? 1) < 4) {
    return section("encounters", "Encounters", "", `<p class="help">Update Owlbear Bestiary Bridge in Obsidian (with BRAT) to send encounters here.</p>`);
  }
  const list = ui.encounters?.encounters ?? [];
  if (!list.length) {
    return section(
      "encounters",
      "Encounters",
      "none sent",
      `<p class="help">Send encounters from Obsidian with the <b>Send to Owlbear</b> button on an encounter block.</p>${saveHiddenHtml()}`,
    );
  }
  const current = currentEncounter()!;
  const from = current.from ? esc(current.from) : "";
  return section(
    "encounters",
    "Encounters",
    `${list.length} sent`,
    `<div class="bar">
      <select id="encounter" aria-label="Encounter">${list
        .map((e) => `<option value="${esc(e.id)}" ${e.id === current.id ? "selected" : ""}>${esc(e.name)}</option>`)
        .join("")}</select>
      <button id="insert-encounter" type="button" ${ui.insertingEncounter ? "disabled" : ""} title="${mode ? "Add these creatures to the list" : "Put these monsters on the map, hidden"}">${mode ? "Add" : "Insert"}</button>
      <button id="remove-encounter" class="icon danger ${ui.confirmRemove ? "confirm" : ""}" type="button" title="${ui.confirmRemove ? "Click again to delete this encounter from the list" : "Delete from the list"}">${ui.confirmRemove ? "Delete?" : ICON.trash}</button>
    </div>
    ${
      mode
        ? `<div class="help enc-summary">${esc(summarize(current.creatures))}${from && ` · ${from}`}</div>`
        : `${encounterTokensHtml(current)}${from && `<div class="help enc-summary">${from}</div>`}`
    }${saveHiddenHtml()}`,
  );
}

/** Oldest plugin protocol that can store an encounter made here. */
const SAVE_PROTOCOL = 6;

/** The hidden, linked tokens on the map, saved as an encounter in Obsidian's list (creature mix only). */
export async function saveHiddenAsEncounter(name: string, replace?: StagedEncounter) {
  if (ui.insertingEncounter) return;
  try {
    const items = await OBR.scene.items.getItems();
    const names = items.filter((i) => !i.visible).flatMap((i) => readCreature(i.metadata)?.name ?? []);
    const encounter = encounterFromTokens(names, name);
    if (!encounter) {
      ui.encounterNotice = "No hidden, linked tokens on the map to save.";
    } else {
      // Same id as the one it replaces, so the plugin swaps it in place.
      if (replace) Object.assign(encounter, { id: replace.id, name: replace.name });
      ui.encounterNotice = "";
      ui.encounterId = encounter.id;
      channel.post({ type: "save-encounter", encounter });
    }
  } catch (err) {
    ui.encounterNotice = `Couldn't save: ${describeError(err)}`;
  }
  render();
}

/** The listed encounter with this name (any case), which saving under that name would replace. */
export function encounterNamed(name: string): StagedEncounter | undefined {
  const key = name.trim().toLowerCase();
  return key ? (ui.encounters?.encounters ?? []).find((e) => e.name.trim().toLowerCase() === key) : undefined;
}

/** Name box and button for saving the map's hidden tokens as an encounter. Map tab only. */
function saveHiddenHtml(): string {
  if (ui.theatre.active) return "";
  const ok = ui.status?.state === "connected" && (ui.status.protocol ?? 1) >= SAVE_PROTOCOL;
  const title = ok
    ? "Save the hidden, linked tokens on the map as an encounter (creature mix only)"
    : ui.status?.state === "connected"
      ? "Update Owlbear Bestiary Bridge in Obsidian to save encounters from the map"
      : "Connect to Obsidian to save encounters";
  const armed = ui.confirmOverwrite !== null && ui.confirmOverwrite === encounterNamed(ui.saveName)?.id;
  return `<div class="bar">
    <input id="save-name" type="text" placeholder="Name for hidden tokens" autocomplete="off" aria-label="Encounter name" value="${esc(ui.saveName)}">
    <button id="save-hidden" type="button" class="${armed ? "danger confirm" : ""}" ${ok && !ui.insertingEncounter ? "" : "disabled"} title="${armed ? "Click again to replace the encounter with this name" : title}">${armed ? "Overwrite?" : "Save hidden"}</button>
  </div>`;
}
