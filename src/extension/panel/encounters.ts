// Adding creatures: from the search box, or from a sent encounter (to the map, or the theatre list).

import { type StagedEncounter, summarize } from "../../shared/encounter";
import { BestiarySearch } from "../../shared/search";
import { describeError } from "../assets";
import { describeInsert, insertCreatures } from "../insert";
import { addCombatants } from "../../shared/theatre";
import { creatureFromEntry, esc, loadIndex, readCombat } from "../common";
import OBR from "@owlbear-rodeo/sdk";
import { ICON } from "./icons";
import { findParty, render, ui } from "./store";
import { changeTheatre } from "./combat";
import { choose } from "./party";
import { channel } from "./bus";

let theatreSearch: { version: string; search: BestiarySearch } | null = null;
export function searchBestiary(query: string) {
  const index = loadIndex();
  if (!index) return [];
  if (theatreSearch?.version !== index.version) theatreSearch = { version: index.version, search: new BestiarySearch(index.creatures) };
  return theatreSearch.search.search(query, 6);
}

export function addToTheatre(entry: { name: string }, count: number) {
  const known = loadIndex()?.creatures.find((c) => c.name === entry.name);
  if (!known) return;
  ui.encounterNotice = "";
  ui.partyNotice = `Added ${count > 1 ? `${known.name} ×${count}` : known.name}.`;
  void changeTheatre(addCombatants(ui.theatre, creatureFromEntry(known), count));
}

/** An encounter's creatures into the list (no tokens). Unknown creatures can't be added. */
export function insertEncounterToTheatre(encounter: StagedEncounter) {
  const index = loadIndex();
  const search = index ? new BestiarySearch(index.creatures) : null;
  let next = ui.theatre;
  const added: string[] = [];
  const unknown: string[] = [];
  for (const spec of encounter.creatures) {
    const entry = search?.find(spec.name);
    if (!entry) {
      unknown.push(spec.name);
      continue;
    }
    const base = creatureFromEntry(entry);
    const maxHp = spec.hp ?? base.maxHp;
    next = addCombatants(next, { ...base, hp: maxHp, maxHp, ac: spec.ac ?? base.ac, init: spec.mod ?? base.init }, spec.count);
    added.push(spec.count > 1 ? `${entry.name} ×${spec.count}` : entry.name);
  }
  ui.encounterNotice =
    (added.length ? `Added ${added.join(", ")}.` : "Nothing added.") + (unknown.length ? ` Not in your bestiary: ${unknown.join(", ")}.` : "");
  void changeTheatre(next);
}

export function currentEncounter(): StagedEncounter | undefined {
  const list = ui.encounters?.encounters ?? [];
  return list.find((e) => e.id === ui.encounterId) ?? list[0];
}

/** Put the chosen encounter's monsters on the map: hidden, linked, numbered. */
export async function insertEncounter() {
  const encounter = currentEncounter();
  if (!encounter || ui.insertingEncounter) return;
  if (ui.theatre.active) {
    insertEncounterToTheatre(encounter);
    if (encounter.party && findParty(encounter.party) && ui.state.party !== encounter.party) await choose(encounter.party);
    return;
  }
  ui.insertingEncounter = true;
  ui.encounterNotice = "";
  render();
  try {
    const index = loadIndex();
    const result = await insertCreatures(encounter.creatures, {
      search: index ? new BestiarySearch(index.creatures) : null,
      art: ui.encounters?.art ?? {},
      saveArt: (art) => channel.post({ type: "save-creature-art", art }),
      hidden: true,
    });
    ui.encounterNotice = describeInsert(result, true);
    if (result.placed.length) ui.encounterNotice += " They're held out of the turn ui.order until you reveal them.";
    ui.state = readCombat(await OBR.scene.getMetadata()); // insert just held the new tokens
    if (encounter.party && findParty(encounter.party) && ui.state.party !== encounter.party) await choose(encounter.party);
  } catch (err) {
    ui.encounterNotice = `Couldn't insert the encounter: ${describeError(err)}`;
  } finally {
    ui.insertingEncounter = false;
    render();
  }
}

export function encounterHtml(): string {
  if (ui.status?.state === "connected" && (ui.status.protocol ?? 1) < 4) {
    return `<div class="section">Encounters</div>
      <p class="help">Update Owlbear Bestiary Bridge in Obsidian (with BRAT) to send ui.encounters here.</p>`;
  }
  const list = ui.encounters?.encounters ?? [];
  if (!list.length) {
    return `<div class="section">Encounters</div>
      <p class="help">Send ui.encounters from Obsidian with the <b>Send to Owlbear</b> button on an encounter block.</p>
      ${ui.encounterNotice ? `<div class="notice">${esc(ui.encounterNotice)}</div>` : ""}`;
  }
  const current = currentEncounter()!;
  const needArt = current.creatures.filter((c) => !ui.encounters?.art[c.name]).map((c) => c.name);
  return `<div class="section">Encounters</div>
    <div class="bar">
      <select id="encounter" aria-label="Encounter">${list
        .map((e) => `<option value="${esc(e.id)}" ${e.id === current.id ? "selected" : ""}>${esc(e.name)}</option>`)
        .join("")}</select>
      <button id="insert-encounter" type="button" ${ui.insertingEncounter ? "disabled" : ""} title="Put these monsters on the map, hidden">Insert</button>
      <button id="remove-encounter" class="icon danger ${ui.confirmRemove ? "confirm" : ""}" type="button" title="${ui.confirmRemove ? "Click again to delete this encounter from the list" : "Delete from the list"}">${ui.confirmRemove ? "Delete?" : ICON.trash}</button>
    </div>
    <div class="help enc-summary">${esc(summarize(current.creatures))}${current.from ? ` · ${esc(current.from)}` : ""}${
      needArt.length ? `<br>First time: you'll pick a token for ${esc(needArt.join(", "))}` : ""
    }</div>
    ${ui.encounterNotice ? `<div class="notice">${esc(ui.encounterNotice)}</div>` : ""}`;
}
