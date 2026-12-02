// Toolbar panel.
// GM: turn order (party, rolls, Start / Next / Previous, hold, click to select, HP) + connection details.
// Players: the turn order only (names and whose turn it is, never HP).

import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import type { EncountersPayload, Party, PartiesPayload, TokenArt } from "../shared/protocol";
import { summarize, type StagedEncounter } from "../shared/encounter";
import { BestiarySearch } from "../shared/search";
import { artFromItem, buildToken, describeError, pickImages, plainText, toArt, tokenSize, viewCentre } from "./assets";
import { describeInsert, insertCreatures } from "./insert";
import { matchKey, nameCandidates } from "../shared/names";
import { matchPicks, rowPositions } from "../shared/party";
import { applyHp, hpBand, parseHpInput } from "../shared/hp";
import {
  EMPTY_THEATRE,
  addCombatants,
  addPcs,
  clearTheatre,
  readTheatre,
  removeEntry,
  theatreTokens,
  updateCombatant,
  type Combatant,
  type TheatreState,
} from "../shared/theatre";
import {
  EMPTY_COMBAT,
  buildEntries,
  publicOrder,
  rollD20,
  moveInTie,
  rerollMonsters as rerollMonstersInit,
  rollMissing as rollMissingInit,
  step,
  tiedWith,
  type CombatState,
  type Entry,
  type PublicOrder,
} from "../shared/turns";
import {
  COMBAT_KEY,
  PC_KEY,
  THEATRE_KEY,
  THEATRE_ORDER_KEY,
  TOKEN_KEY,
  clean,
  combatTokens,
  creatureFromEntry,
  esc,
  getLastParty,
  getPort,
  getUnticked,
  getUseMaxHp,
  labelOf,
  loadEncounters,
  loadIndex,
  loadParties,
  openChannel,
  readCombat,
  readCreature,
  readOrder,
  readPc,
  setLastParty,
  setPort,
  setUnticked,
  setUseMaxHp,
  type BridgeStatus,
  type ChannelMessage,
} from "./common";
import { followTheme } from "./theme";

const root = document.getElementById("app")!;
let role: "GM" | "PLAYER" = "PLAYER";
let status: BridgeStatus | null = null;
let parties: PartiesPayload | null = loadParties();
let partyError = "";
/** The combat being shown: the scene's (tokens) or, in theatre mode, the theatre's (a list). */
let state: CombatState = { ...EMPTY_COMBAT };
/** The scene's own combat, kept while theatre mode shows another. */
let sceneState: CombatState = { ...EMPTY_COMBAT };
let theatre: TheatreState = { ...EMPTY_THEATRE };
/** What players see of the theatre combat, from the room. */
let theatreOrder: (PublicOrder & { active?: boolean }) | null = null;
/** Entry whose player-facing name is being edited. */
let editingName: string | null = null;
let confirmClear = false;
/** Map entry whose bin was clicked once (a second click deletes its token). */
let confirmBin: string | null = null;
let items: Item[] = [];
let order: PublicOrder | null = null;
let formOpen: { editing: string | null } | null = null;
/** What's typed in the party form, kept across re-renders (which rebuild the panel). */
let formDraft: { name: string; checked: string[]; extra: string } | null = null;
/** The party the form just asked the plugin to save; applied to the scene once it says OK. */
let savingParty: { name: string; members: string[] } | null = null;
let confirmEnd = false;
let lastPartyApplied = false;
/** Entry whose HP box is open. */
let editingHp: string | null = null;
let partyNotice = "";
let inserting = false;
let encounters: EncountersPayload | null = loadEncounters();
let encounterId: string | null = null;
let encounterNotice = "";
let insertingEncounter = false;
let confirmRemove = false;
let hpError = "";
/** The Connection section stays open across redraws. */
let connOpen = false;

const ICON = {
  eye: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M2 2l20 20"/></svg>`,
  up: `<svg viewBox="0 0 24 24" width="12" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>`,
  down: `<svg viewBox="0 0 24 24" width="12" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`,
  skull: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.4 3 5.6V20h10v-3.4c1.8-1.2 3-3 3-5.6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11.5" r="1.3"/><circle cx="15" cy="11.5" r="1.3"/><path d="M10 20v-2.5M14 20v-2.5"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`,
  dice: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>`,
};

// ------------------------------------------------------------ background messages

const channel = openChannel((msg: ChannelMessage) => {
  if (msg.type === "status") {
    status = msg.status;
    render();
  } else if (msg.type === "encounters") {
    encounters = msg.payload;
    if (msg.error) encounterNotice = msg.error;
    render();
  } else if (msg.type === "parties") {
    parties = msg.parties;
    partyError = msg.error ?? "";
    if (msg.error && !formOpen) partyNotice = msg.error;
    // Only the reply to our own save closes the form; other updates must not wipe what's typed.
    if (savingParty) {
      const saved = savingParty;
      savingParty = null;
      if (!msg.error) {
        formOpen = null;
        formDraft = null;
        setLastParty(saved.name);
        lastPartyApplied = false;
        void save({ party: saved.name, members: saved.members });
      }
    }
    void syncPartyMembers();
    render();
  }
});

// ------------------------------------------------------------ state

const entries = (): Entry[] => {
  const { monsters, pcs } = theatre.active ? theatreTokens(theatre) : combatTokens(items);
  return buildEntries(monsters, pcs, state);
};

async function save(next: Partial<CombatState>) {
  state = { ...state, ...next };
  if (theatre.active) {
    theatre = { ...theatre, combat: state };
    await writeTheatre();
  } else {
    // Unset fields (turn/party = null) are left out; reading fills them back in.
    await OBR.scene.setMetadata({ [COMBAT_KEY]: clean(state) });
  }
  render();
}

// ------------------------------------------------------------ theatre of the mind

/** Store the theatre combat in the room (no map needed) and publish what players see. */
async function writeTheatre() {
  const order = publicOrder(entries(), theatre.combat);
  await OBR.room.setMetadata({ [THEATRE_KEY]: clean(theatre), [THEATRE_ORDER_KEY]: clean({ active: theatre.active, ...order }) });
}

async function changeTheatre(next: TheatreState) {
  theatre = next;
  state = next.combat;
  await writeTheatre();
  render();
}

/** Switch between the map's tokens and a list of statblocks and PCs. */
async function setTheatre(on: boolean) {
  theatre = { ...theatre, active: on };
  state = on ? theatre.combat : sceneState;
  lastPartyApplied = false;
  await writeTheatre();
  render();
  await syncPartyMembers();
}

const combatantOf = (entry: Entry): Combatant | undefined => theatre.combatants.find((c) => c.id === entry.tokens[0]?.id);

/** The bestiary name behind a monster row (the token's link, or the theatre's combatant). */
function creatureNameOf(entry: Entry): string | null {
  if (theatre.active) return combatantOf(entry)?.creature ?? null;
  const token = items.find((i) => i.id === entry.tokens[0]?.id);
  return token ? (readCreature(token.metadata)?.name ?? null) : null;
}

let theatreSearch: { version: string; search: BestiarySearch } | null = null;
function searchBestiary(query: string) {
  const index = loadIndex();
  if (!index) return [];
  if (theatreSearch?.version !== index.version) theatreSearch = { version: index.version, search: new BestiarySearch(index.creatures) };
  return theatreSearch.search.search(query, 6);
}

function addToTheatre(entry: { name: string }, count: number) {
  const known = loadIndex()?.creatures.find((c) => c.name === entry.name);
  if (!known) return;
  encounterNotice = "";
  partyNotice = `Added ${count > 1 ? `${known.name} ×${count}` : known.name}.`;
  void changeTheatre(addCombatants(theatre, creatureFromEntry(known), count));
}

/** An encounter's creatures into the list (no tokens). Unknown creatures can't be added. */
function insertEncounterToTheatre(encounter: StagedEncounter) {
  const index = loadIndex();
  const search = index ? new BestiarySearch(index.creatures) : null;
  let next = theatre;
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
  encounterNotice =
    (added.length ? `Added ${added.join(", ")}.` : "Nothing added.") + (unknown.length ? ` Not in your bestiary: ${unknown.join(", ")}.` : "");
  void changeTheatre(next);
}

const findParty = (name: string | null): Party | undefined => parties?.parties.find((p) => p.name === name);

/** Keep the scene's member list in step with an edited party; apply the remembered party once. */
async function syncPartyMembers() {
  if (role !== "GM") return;
  if (state.party) {
    const party = findParty(state.party);
    if (party && JSON.stringify(party.members) !== JSON.stringify(state.members)) await save({ members: party.members });
    return;
  }
  const last = getLastParty();
  if (!lastPartyApplied && last && findParty(last)) {
    lastPartyApplied = true;
    await choose(last);
  }
}

async function choose(partyName: string) {
  const party = findParty(partyName);
  setLastParty(party ? party.name : null);
  await save({ party: party?.name ?? null, members: party?.members ?? [] });
}

// ------------------------------------------------------------ insert party

/** The party members ticked for Insert party / Re-pick (everyone unless unticked). */
function selectedMembers(): string[] {
  const out = new Set(state.party ? getUnticked(state.party) : []);
  return state.members.filter((m) => !out.has(m));
}

/**
 * Put the chosen party's ticked PCs on the map, linked. PCs already on the map are skipped (and
 * linked, if they're only named after the PC). Images come from the saved links in the vault;
 * any PC without one, or everyone with `repick`, is chosen in Owlbear's asset picker and
 * matched by name. Picked images that match nobody are placed unlinked.
 */
async function insertParty(repick: boolean) {
  const members = selectedMembers();
  if (!members.length || inserting) return;
  if (theatre.active) {
    const next = addPcs(theatre, members);
    const added = next.pcs.filter((p) => !theatre.pcs.includes(p));
    partyNotice = added.length ? `Added ${added.join(", ")}.` : "They're all in the list already.";
    await changeTheatre(next);
    return;
  }
  inserting = true;
  partyNotice = "";
  try {
    const byKey = new Map(members.map((m) => [matchKey(m), m]));
    const present = new Set<string>();
    const toLink: { id: string; pc: string }[] = [];
    const art: Record<string, TokenArt> = { ...(parties?.art ?? {}) };
    // PCs already on the map teach us their token, so next time they can be inserted.
    const saved: Record<string, TokenArt> = {};
    const learn = (m: string, item: Item) => {
      if (!art[m] && isImage(item) && item.image?.url) saved[m] = art[m] = artFromItem(item);
    };
    for (const item of await OBR.scene.items.getItems()) {
      const pc = readPc(item.metadata);
      if (pc) {
        const m = byKey.get(matchKey(pc));
        if (m) {
          present.add(m);
          learn(m, item);
        }
        continue;
      }
      if (item.layer !== "CHARACTER" || readCreature(item.metadata)) continue;
      for (const candidate of nameCandidates({ name: item.name, label: labelOf(item) })) {
        const m = byKey.get(matchKey(candidate));
        if (m && !present.has(m)) {
          present.add(m);
          toLink.push({ id: item.id, pc: m });
          learn(m, item);
          break;
        }
      }
    }

    const need = repick ? members : members.filter((m) => !present.has(m) && !art[m]);
    const unmatched: TokenArt[] = [];
    let pickerError = "";
    if (need.length) {
      const { picks, error } = await pickImages(
        need.length === 1 ? need[0] : "",
        true,
        need.length === 1 ? `Choose the token for ${need[0]}` : `Choose the tokens for ${need.join(", ")}`,
      );
      pickerError = error ?? "";
      const result = matchPicks(
        picks.map((p) => ({ name: p.name, label: plainText(p.text) })),
        need,
      );
      for (const [m, i] of result.matched) saved[m] = art[m] = toArt(picks[i]);
      for (const i of result.unmatched) unmatched.push(toArt(picks[i]));
    }
    if (Object.keys(saved).length) channel.post({ type: "save-art", art: saved });

    const placing = [
      ...members.filter((m) => !present.has(m) && art[m]).map((m) => ({ pc: m as string | null, art: art[m] })),
      ...unmatched.map((a) => ({ pc: null, art: a })),
    ];
    const missing = members.filter((m) => !present.has(m) && !art[m]);

    if (toLink.length) {
      const pcFor = new Map(toLink.map((t) => [t.id, t.pc]));
      await OBR.scene.items.updateItems([...pcFor.keys()], (drafts) => {
        for (const d of drafts) d.metadata[PC_KEY] = { name: pcFor.get(d.id) };
      });
    }
    if (placing.length) {
      const dpi = await OBR.scene.grid.getDpi();
      const spacing = Math.max(dpi, ...(await Promise.all(placing.map((p) => tokenSize(p.art)))));
      const center = await viewCentre();
      const spots = await Promise.all(rowPositions(center, placing.length, spacing).map((p) => OBR.scene.grid.snapPosition(p)));
      const tokens = placing.map(({ pc, art: a }, i) => buildToken(a, spots[i], pc ? { [PC_KEY]: { name: pc } } : {}));
      await OBR.scene.items.addItems(tokens);
    }

    const parts: string[] = [];
    const placed = placing.filter((p) => p.pc).map((p) => p.pc);
    if (placed.length) parts.push(`Added ${placed.join(", ")}`);
    if (toLink.length) parts.push(`linked ${toLink.map((t) => t.pc).join(", ")} already on the map`);
    if (unmatched.length) parts.push(`placed ${unmatched.map((a) => a.name).join(", ")} unlinked (no PC with that name)`);
    if (missing.length && !pickerError) parts.push(`no token picked for ${missing.join(", ")}`);
    if (pickerError) {
      parts.push(
        `Owlbear's token picker didn't open (${pickerError}). Drag ${missing.length ? missing.join(", ") : "the party"} ` +
          "onto the map from your library once and press Insert party again: it will remember them",
      );
    }
    partyNotice = parts.length ? `${parts.join("; ")}.` : "Everyone's already on the map.";
  } catch (err) {
    partyNotice = `Couldn't insert the party: ${describeError(err)}`;
  } finally {
    inserting = false;
    render();
  }
}

// ------------------------------------------------------------ encounters

function currentEncounter(): StagedEncounter | undefined {
  const list = encounters?.encounters ?? [];
  return list.find((e) => e.id === encounterId) ?? list[0];
}

/** Put the chosen encounter's monsters on the map: hidden, linked, numbered. */
async function insertEncounter() {
  const encounter = currentEncounter();
  if (!encounter || insertingEncounter) return;
  if (theatre.active) {
    insertEncounterToTheatre(encounter);
    if (encounter.party && findParty(encounter.party) && state.party !== encounter.party) await choose(encounter.party);
    return;
  }
  insertingEncounter = true;
  encounterNotice = "";
  render();
  try {
    const index = loadIndex();
    const result = await insertCreatures(encounter.creatures, {
      search: index ? new BestiarySearch(index.creatures) : null,
      art: encounters?.art ?? {},
      saveArt: (art) => channel.post({ type: "save-creature-art", art }),
      hidden: true,
    });
    encounterNotice = describeInsert(result, true);
    if (result.placed.length) encounterNotice += " They're held out of the turn order until you reveal them.";
    state = readCombat(await OBR.scene.getMetadata()); // insert just held the new tokens
    if (encounter.party && findParty(encounter.party) && state.party !== encounter.party) await choose(encounter.party);
  } catch (err) {
    encounterNotice = `Couldn't insert the encounter: ${describeError(err)}`;
  } finally {
    insertingEncounter = false;
    render();
  }
}

function encounterHtml(): string {
  if (status?.state === "connected" && (status.protocol ?? 1) < 4) {
    return `<div class="section">Encounters</div>
      <p class="help">Update Owlbear Bestiary Bridge in Obsidian (with BRAT) to send encounters here.</p>`;
  }
  const list = encounters?.encounters ?? [];
  if (!list.length) {
    return `<div class="section">Encounters</div>
      <p class="help">Send encounters from Obsidian with the <b>Send to Owlbear</b> button on an encounter block.</p>
      ${encounterNotice ? `<div class="notice">${esc(encounterNotice)}</div>` : ""}`;
  }
  const current = currentEncounter()!;
  const needArt = current.creatures.filter((c) => !encounters?.art[c.name]).map((c) => c.name);
  return `<div class="section">Encounters</div>
    <div class="bar">
      <select id="encounter" aria-label="Encounter">${list
        .map((e) => `<option value="${esc(e.id)}" ${e.id === current.id ? "selected" : ""}>${esc(e.name)}</option>`)
        .join("")}</select>
      <button id="insert-encounter" type="button" ${insertingEncounter ? "disabled" : ""} title="Put these monsters on the map, hidden">Insert</button>
      <button id="remove-encounter" class="icon danger ${confirmRemove ? "confirm" : ""}" type="button" title="${confirmRemove ? "Click again to delete this encounter from the list" : "Delete from the list"}">${confirmRemove ? "Delete?" : ICON.trash}</button>
    </div>
    <div class="help enc-summary">${esc(summarize(current.creatures))}${current.from ? ` · ${esc(current.from)}` : ""}${
      needArt.length ? `<br>First time: you'll pick a token for ${esc(needArt.join(", "))}` : ""
    }</div>
    ${encounterNotice ? `<div class="notice">${esc(encounterNotice)}</div>` : ""}`;
}

/** Bring an entry to the front: its tokens selected on the map, or (theatre) its statblock opened. */
async function selectTokens(entry: Entry | undefined) {
  if (theatre.active) {
    const name = entry ? creatureNameOf(entry) : null;
    if (name) channel.post({ type: "show", name });
    return;
  }
  const ids = entry?.tokens.map((t) => t.id) ?? [];
  if (ids.length) await OBR.player.select(ids, true);
}

async function move(dir: 1 | -1) {
  const list = entries();
  const next = step(list, state, dir);
  await save(next);
  await selectTokens(list.find((e) => e.id === next.turn));
}

async function rollMissing() {
  await save({ init: rollMissingInit(entries(), state.init, rollD20) });
}

/** Roll again for every monster; the PCs' typed rolls stay. */
async function rerollMonsters() {
  await save(rerollMonstersInit(entries(), state, rollD20));
}

/** 0.2.0 kept one roll / hold per creature ("m:goblin"); move them onto each token. */
async function migrateGroupKeys() {
  if (role !== "GM") return;
  const legacy = (id: string) => id.startsWith("m:");
  if (!Object.keys(state.init).some(legacy) && !state.held.some(legacy)) return;
  const init: Record<string, number> = {};
  for (const [id, value] of Object.entries(state.init)) if (!legacy(id)) init[id] = value;
  const held = state.held.filter((id) => !legacy(id));
  for (const e of entries()) {
    if (e.kind !== "monster") continue;
    if (e.init !== null) init[e.id] = e.init;
    if (e.held && !held.includes(e.id)) held.push(e.id);
  }
  const turn = state.turn && legacy(state.turn) ? (entries().find((e) => e.group === state.turn)?.id ?? null) : state.turn;
  await save({ init, held, turn });
}

/** In or out of the fight (turn order only; the token on the map isn't touched). */
async function toggleHeld(entry: Entry) {
  const held = entry.held ? state.held.filter((id) => id !== entry.id && id !== entry.group) : [...state.held, entry.id];
  // Joining by hand ends the "held until revealed" wait; a token hidden by the skull comes back.
  if (entry.held && !theatre.active && (state.pending ?? []).includes(entry.id)) await setVisible(entry, true);
  await save(entry.held ? { held, pending: (state.pending ?? []).filter((id) => id !== entry.id) } : { held });
}

async function setVisible(entry: Entry, visible: boolean) {
  const ids = entry.tokens.map((t) => t.id);
  if (ids.length) await OBR.scene.items.updateItems(ids, (drafts) => void drafts.forEach((d) => (d.visible = visible)));
}

/** Skull: out of the fight (and off the map) but kept, so the same token can come back later. */
async function markDowned(entry: Entry) {
  if (theatre.active) {
    await save({ held: [...new Set([...state.held, entry.id])] });
    return;
  }
  await setVisible(entry, false);
  await save({ held: [...new Set([...state.held, entry.id])], pending: [...new Set([...(state.pending ?? []), entry.id])] });
}

/** Bin: out of the fight for good. On a map the token is deleted too, when Owlbear lets us. */
async function removeFromCombat(entry: Entry, all: Entry[]) {
  if (theatre.active) {
    await changeTheatre(removeEntry(theatre, entry.id, all));
    return;
  }
  const next = removeEntry({ ...EMPTY_THEATRE, combat: state }, entry.id, all).combat;
  const waiting = (state.pending ?? []).filter((id) => id !== entry.id);
  try {
    await OBR.scene.items.deleteItems(entry.tokens.map((t) => t.id));
  } catch {
    hpError = "Couldn't delete the token (is it locked?). It's out of the turn order; delete it by hand.";
  }
  await save({ ...next, pending: waiting });
}

/** A changed roll drops any hand-made position among ties. */
function withoutTie(id: string): Record<string, number> {
  const tiebreak = { ...(state.tiebreak ?? {}) };
  delete tiebreak[id];
  return tiebreak;
}

async function applyHpTo(entry: Entry, value: string) {
  const op = parseHpInput(value);
  if (!op) {
    hpError = "Try 7, +5, =20 or max 30";
    return false;
  }
  if (theatre.active) {
    const c = combatantOf(entry);
    if (c) await changeTheatre(updateCombatant(theatre, entry.id, applyHp(c, op)));
    hpError = "";
    return true;
  }
  const ids = entry.tokens.map((t) => t.id);
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      const c = readCreature(d.metadata);
      if (c) d.metadata[TOKEN_KEY] = clean({ ...c, ...applyHp(c, op) });
    }
  });
  hpError = "";
  return true;
}

// ------------------------------------------------------------ rendering

let renderQueued = false;

function render() {
  // Don't rebuild the list under the GM's fingers while they type a number.
  const active = document.activeElement as HTMLElement | null;
  // Checkboxes can't lose typed text, so only text boxes hold the redraw back.
  // The add box is kept as typed (and focused) so several creatures can be added in a row.
  const keep = active?.id === "theatre-search" ? (active as HTMLInputElement).value : null;
  if (keep === null && active && root.contains(active) && active.tagName === "INPUT" && (active as HTMLInputElement).type !== "checkbox") {
    renderQueued = true;
    return;
  }
  renderQueued = false;
  captureForm();
  root.innerHTML = role === "GM" ? gmHtml() : playerHtml();
  if (role === "GM") wireGm();
  if (keep !== null) {
    const box = document.getElementById("theatre-search") as HTMLInputElement | null;
    if (box) {
      box.value = keep;
      box.focus();
    }
  }
}

function captureForm() {
  const form = document.getElementById("party-form");
  if (!form) return;
  formDraft = {
    name: (document.getElementById("party-name") as HTMLInputElement).value,
    checked: [...form.querySelectorAll<HTMLInputElement>(".member input:checked")].map((i) => i.value),
    extra: (document.getElementById("party-extra") as HTMLInputElement).value,
  };
}

document.addEventListener("focusout", () => setTimeout(() => renderQueued && render(), 0));

function playerHtml(): string {
  const shown = theatreOrder?.active ? theatreOrder : order;
  const list = shown?.entries ?? [];
  return `
    <header><h1>Initiative</h1>${shown && shown.round > 0 ? `<span class="round">Round ${shown.round}</span>` : ""}</header>
    ${
      list.length
        ? `<ol class="public">${list.map((e) => `<li class="${e.active ? "active" : ""}">${esc(e.name)}</li>`).join("")}</ol>`
        : `<p class="help">No turn order yet.</p>`
    }`;
}

function connDot(): string {
  const s = status;
  const cls = !s ? "pending" : s.state === "connected" ? (s.error ? "warn" : "ok") : s.state === "offline" ? "fail" : "pending";
  const title =
    s?.state === "connected"
      ? `Connected to ${s.vault} · ${s.creatures ?? 0} creatures`
      : s?.state === "offline"
        ? `Not connected to Obsidian: ${s.error ?? ""}`
        : "Connecting to Obsidian…";
  return `<span class="conn ${cls}" title="${esc(title)}"></span>`;
}

function partyOptions(): string {
  const list = parties?.parties ?? [];
  const opt = (p: Party) => `<option value="${esc(p.name)}" ${p.name === state.party ? "selected" : ""}>${esc(p.name)}</option>`;
  return `<option value="" ${state.party ? "" : "selected"}>No party</option>` + list.map(opt).join("");
}

function rowHtml(e: Entry, index: number, all: Entry[]): string {
  const up = tiedWith(all, index, -1);
  const down = tiedWith(all, index, 1);
  const tie =
    up || down
      ? `<span class="tie">${up ? `<button class="icon move-up" type="button" title="Act before ${esc(all[index - 1].name)}">${ICON.up}</button>` : "<span></span>"}${
          down ? `<button class="icon move-down" type="button" title="Act after ${esc(all[index + 1].name)}">${ICON.down}</button>` : "<span></span>"
        }</span>`
      : `<span class="tie"></span>`;
  const cls = [e.kind, e.id === state.turn && state.round > 0 ? "active" : "", e.held ? "held" : "", e.down ? "down" : ""]
    .filter(Boolean)
    .join(" ");
  const t = e.tokens[0];
  const hps =
    e.kind !== "monster"
      ? `<span class="tag">PC</span>`
      : editingHp === e.id
        ? `<input class="hp-input" type="text" inputmode="numeric" placeholder="7 · +5 · =20" aria-label="Damage or heal ${esc(e.name)}">`
        : `<button class="chip ${hpBand({ hp: t.hp ?? 0, maxHp: t.maxHp ?? 1 })}" type="button" title="Damage or heal">${t.hp}/${t.maxHp}</button>`;
  const combatant = theatre.active && e.kind === "monster" ? combatantOf(e) : undefined;
  const nameCell =
    editingName === e.id
      ? `<input class="name-input" type="text" maxlength="40" value="${esc(combatant?.display ?? "")}" aria-label="Name players see for ${esc(e.name)}">`
      : `<button class="name" type="button" title="${theatre.active ? `Open the statblock${combatant ? ` · players see “${esc(combatant.display)}”` : ""}` : "Select on the map"}">${esc(e.name)}</button>`;
  const monster = e.kind === "monster";
  const binConfirm = confirmBin === e.id;
  const theatreButtons = `${
    monster && !e.held
      ? `<button class="icon skull" type="button" title="Downed: out of the turn order and players' list${theatre.active ? "" : ", token hidden (reveal it to reuse it)"}">${ICON.skull}</button>`
      : `<span class="icon-spacer"></span>`
  }${
    monster || theatre.active
      ? `<button class="icon remove ${binConfirm ? "danger confirm" : ""}" type="button" title="${
          theatre.active ? "Remove from the list" : binConfirm ? "Click again to delete the token" : "Remove from combat and delete the token"
        }">${binConfirm ? "Delete?" : ICON.trash}</button>`
      : `<span class="icon-spacer"></span>`
  }${theatre.active ? (combatant ? `<button class="icon rename" type="button" title="Change the name players see">${ICON.pencil}</button>` : `<span class="icon-spacer"></span>`) : ""}`;
  return `
    <li class="${cls}${theatre.active ? " theatre" : ""}" data-id="${esc(e.id)}">
      <input class="init" type="number" inputmode="numeric" value="${e.init ?? ""}" placeholder="–" aria-label="Initiative for ${esc(e.name)}">
      ${tie}
      ${nameCell}
      ${hps}
      ${e.kind === "monster" ? `<button class="icon reroll" type="button" title="Roll d20 ${e.mod >= 0 ? "+" : ""}${e.mod}">${ICON.dice}</button>` : `<span class="icon-spacer"></span>`}
      <button class="icon hold" type="button" title="${
        e.held ? "Not in the fight yet (skipped, hidden from players' list): click to join" : "In the fight: click to hold back"
      }">${e.held ? ICON.eyeOff : ICON.eye}</button>
      ${theatreButtons}
    </li>`;
}

function gmHtml(): string {
  const list = entries();
  const started = state.round > 0;
  const party = findParty(state.party);
  const s = status;
  return `
    <header><h1>Turn order</h1>${connDot()}${started ? `<span class="round">Round ${state.round}</span>` : ""}</header>
    ${
      s?.state === "offline"
        ? `<div class="banner">Not connected to Obsidian${s.error && !/not reachable/.test(s.error) ? `: ${esc(s.error)}` : ""}. Is Obsidian open with Owlbear Bestiary Bridge enabled? Linking, HP and turns still work. <button id="banner-reconnect" type="button">Reconnect</button></div>`
        : ""
    }
    <label class="opt" title="Run the fight as a list of statblocks and characters: no map or tokens needed"><input id="theatre-mode" type="checkbox" ${theatre.active ? "checked" : ""}> Theatre of the mind</label>
    <div class="bar">
      <select id="party" aria-label="Party">${partyOptions()}</select>
      <button id="new-party" type="button" title="New party">New</button>
      ${party ? `<button id="edit-party" type="button" title="Edit party">Edit</button>` : ""}
    </div>
    ${formOpen ? partyFormHtml() : ""}
    ${
      state.members.length
        ? `<div class="members pick" title="Untick anyone who isn't playing: they're left out of Insert party">${state.members
            .map(
              (m) =>
                `<label class="member"><input type="checkbox" class="pick-member" value="${esc(m)}" ${selectedMembers().includes(m) ? "checked" : ""}> ${esc(m)}</label>`,
            )
            .join("")}</div>
    <div class="bar">
      <button id="insert-party" type="button" title="${theatre.active ? "Add the ticked characters to the list" : "Put the ticked characters' tokens on the map, linked"}" ${inserting || !selectedMembers().length ? "disabled" : ""}>${theatre.active ? "Add party" : "Insert party"}</button>
      ${theatre.active ? "" : `<button id="repick" type="button" title="Choose the ticked characters' token images again" ${selectedMembers().length ? "" : "disabled"}>Re-pick tokens</button>`}
    </div>`
        : ""
    }
    ${partyNotice ? `<div class="notice">${esc(partyNotice)}</div>` : ""}
    ${theatre.active ? theatreAddHtml() : ""}
    ${encounterHtml()}
    <label class="opt" title="New creatures start on their highest possible HP (needs hit dice in the statblock) instead of the average"><input id="max-hp" type="checkbox" ${getUseMaxHp() ? "checked" : ""}> Max HP for new creatures${
      getUseMaxHp() && s?.state === "connected" && (s.protocol ?? 1) < 5 ? ` <span class="help">(update Owlbear Bestiary Bridge to use this)</span>` : ""
    }</label>
    <div class="section">Initiative</div>
    <div class="bar">
      <button id="roll" type="button" title="Roll for monsters without a number">Roll</button>
      ${list.some((e) => e.kind === "monster" && e.init !== null) ? `<button id="reroll-all" type="button" title="Roll again for every monster (PC rolls stay)">Reroll</button>` : ""}
      ${started ? `<button id="prev" type="button" title="Previous turn">◀</button>` : ""}
      <button id="next" class="primary" type="button">${started ? "Next ▶" : "Start"}</button>
      ${started || Object.keys(state.init).length ? `<button id="end" type="button">${confirmEnd ? "End combat?" : "End"}</button>` : ""}
    </div>
    ${hpError ? `<div class="error">${esc(hpError)}</div>` : ""}
    ${
      list.length
        ? `<ol class="order">${list.map(rowHtml).join("")}</ol>`
        : theatre.active
          ? `<p class="help">Add creatures and characters above to build the order. No map needed.</p>`
          : `<p class="help">Link tokens (right-click → <b>Statblock &amp; HP</b>) or insert a party to build the order.</p>`
    }
    ${theatre.active && (theatre.combatants.length || theatre.pcs.length) ? `<div class="bar"><button id="clear-theatre" type="button" class="${confirmClear ? "danger confirm" : ""}" title="Empty the list (the party stays selected)">${confirmClear ? "Clear the whole list?" : "Clear list"}</button></div>` : ""}
    <details class="conn-details" ${connOpen ? "open" : ""}>
      <summary>Connection</summary>
      <p class="help">${
        s?.state === "connected"
          ? `Connected to “${esc(s.vault ?? "")}” · ${s.creatures ?? 0} creatures${s.syncedAt ? ` · synced ${new Date(s.syncedAt).toLocaleTimeString()}` : ""}${s.error ? `<br>${esc(s.error)}` : ""}${(s.protocol ?? 1) < 2 ? "<br>Update Owlbear Bestiary Bridge in Obsidian to use parties." : ""}`
          : s?.state === "offline"
            ? `Not connected: ${esc(s.error ?? "")}. Is Obsidian open with Owlbear Bestiary Bridge enabled?`
            : "Connecting…"
      }</p>
      <div class="bar">
        <button id="reconnect" type="button">Reconnect</button>
        <button id="refresh" type="button" ${s?.state === "connected" ? "" : "disabled"}>Refresh bestiary</button>
      </div>
      <label>Port <input id="port" type="number" min="1024" max="65535" value="${getPort()}"></label>
      <button id="save-port" type="button">Save port</button>
    </details>`;
}

/** Search box and count for adding creatures straight from the bestiary. */
function theatreAddHtml(): string {
  const hasIndex = !!loadIndex();
  return `<div class="section">Add creatures</div>
    ${
      hasIndex
        ? `<div class="bar">
      <input id="theatre-search" type="text" list="theatre-matches" placeholder="Search your bestiary" autocomplete="off" aria-label="Creature to add">
      <datalist id="theatre-matches"></datalist>
      <input id="theatre-count" type="number" min="1" max="50" value="1" aria-label="How many">
      <button id="theatre-add" type="button">Add</button>
    </div>`
        : `<p class="help">Connect to Obsidian to search your bestiary, or send an encounter from Obsidian.</p>`
    }`;
}

function partyFormHtml(): string {
  const editing = formOpen?.editing ? findParty(formOpen.editing) : undefined;
  const members = new Set(formDraft?.checked ?? editing?.members ?? []);
  const known = [...new Set([...(parties?.pcs ?? []), ...members])].sort((a, b) => a.localeCompare(b));
  return `
    <form id="party-form" class="party-form">
      <input id="party-name" type="text" placeholder="Party name" value="${esc(formDraft?.name ?? editing?.name ?? "")}" ${editing ? "readonly" : ""}>
      <div class="members">${
        known.length
          ? known
              .map(
                (n) =>
                  `<label class="member"><input type="checkbox" value="${esc(n)}" ${members.has(n) ? "checked" : ""}> ${esc(n)}</label>`,
              )
              .join("")
          : `<span class="help">No PCs known yet: add names below.</span>`
      }</div>
      <input id="party-extra" type="text" placeholder="More names, comma separated" value="${esc(formDraft?.extra ?? "")}">
      ${partyError ? `<div class="error">${esc(partyError)}</div>` : ""}
      <div class="bar">
        <button type="submit" class="primary">Save</button>
        <button id="party-cancel" type="button">Cancel</button>
        ${editing ? `<button id="party-delete" type="button">Delete</button>` : ""}
      </div>
    </form>`;
}

// ------------------------------------------------------------ events

function wireGm() {
  const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener("click", fn);

  document.getElementById("party")?.addEventListener("change", (e) => void choose((e.target as HTMLSelectElement).value));
  document.querySelectorAll<HTMLInputElement>("input.pick-member").forEach((box) =>
    box.addEventListener("change", () => {
      if (!state.party) return;
      const ticked = new Set([...document.querySelectorAll<HTMLInputElement>("input.pick-member:checked")].map((i) => i.value));
      setUnticked(state.party, state.members.filter((m) => !ticked.has(m)));
      for (const id of ["insert-party", "repick"]) (document.getElementById(id) as HTMLButtonElement | null)?.toggleAttribute("disabled", !ticked.size);
    }),
  );
  document.getElementById("theatre-mode")?.addEventListener("change", (e) => void setTheatre((e.target as HTMLInputElement).checked));
  on("clear-theatre", () => {
    if (!confirmClear) {
      confirmClear = true;
      render();
      setTimeout(() => {
        confirmClear = false;
        render();
      }, 3000);
      return;
    }
    confirmClear = false;
    partyNotice = "";
    void changeTheatre(clearTheatre(theatre));
  });
  const search = document.getElementById("theatre-search") as HTMLInputElement | null;
  if (search) {
    const fill = () => {
      const list = document.getElementById("theatre-matches");
      if (list) list.innerHTML = searchBestiary(search.value).map((c) => `<option value="${esc(c.name)}"></option>`).join("");
    };
    const add = () => {
      const known = loadIndex()?.creatures.find((c) => c.name.toLowerCase() === search.value.trim().toLowerCase()) ?? searchBestiary(search.value)[0];
      const count = Math.max(1, Math.min(50, Math.trunc(Number((document.getElementById("theatre-count") as HTMLInputElement).value)) || 1));
      if (known) {
        search.value = "";
        addToTheatre(known, count);
      }
    };
    search.addEventListener("input", fill);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") add();
    });
    on("theatre-add", add);
  }
  on("insert-party", () => void insertParty(false));
  on("insert-encounter", () => void insertEncounter());
  on("remove-encounter", () => {
    const e = currentEncounter();
    if (!e) return;
    // Two clicks, so a stray click can't delete an encounter.
    if (!confirmRemove) {
      confirmRemove = true;
      render();
      setTimeout(() => {
        confirmRemove = false;
        render();
      }, 3000);
      return;
    }
    confirmRemove = false;
    encounterNotice = `Removed “${e.name}” from the list.`;
    encounterId = null;
    channel.post({ type: "remove-encounter", id: e.id });
  });
  document.getElementById("encounter")?.addEventListener("change", (e) => {
    encounterId = (e.target as HTMLSelectElement).value;
    encounterNotice = "";
    render();
  });
  on("repick", () => void insertParty(true));
  on("new-party", () => {
    formOpen = { editing: null };
    formDraft = null;
    partyError = "";
    render();
  });
  on("edit-party", () => {
    formOpen = { editing: state.party };
    formDraft = null;
    partyError = "";
    render();
  });
  on("party-cancel", () => {
    formOpen = null;
    formDraft = null;
    render();
  });
  on("party-delete", () => {
    if (formOpen?.editing) channel.post({ type: "delete-party", name: formOpen.editing });
    formOpen = null;
    formDraft = null;
    void choose("");
  });
  document.getElementById("party-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = (document.getElementById("party-name") as HTMLInputElement).value.trim();
    const checked = [...document.querySelectorAll<HTMLInputElement>("#party-form .member input:checked")].map((i) => i.value);
    const extra = (document.getElementById("party-extra") as HTMLInputElement).value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name) {
      partyError = "Give the party a name";
      render();
      return;
    }
    const members = [...new Set([...checked, ...extra])];
    savingParty = { name, members };
    channel.post({ type: "save-party", name, members });
  });

  document.querySelector("details.conn-details")?.addEventListener("toggle", (e) => (connOpen = (e.target as HTMLDetailsElement).open));
  document.getElementById("max-hp")?.addEventListener("change", (e) => setUseMaxHp((e.target as HTMLInputElement).checked));
  on("roll", () => void rollMissing());
  on("reroll-all", () => void rerollMonsters());
  on("next", () => void move(1));
  on("prev", () => void move(-1));
  on("end", () => {
    if (!confirmEnd) {
      confirmEnd = true;
      render();
      setTimeout(() => {
        confirmEnd = false;
        render();
      }, 4000);
      return;
    }
    confirmEnd = false;
    // Monsters waiting hidden for a reveal stay held.
    const waiting = new Set(state.pending ?? []);
    void save({ round: 0, turn: null, init: {}, held: state.held.filter((id) => waiting.has(id)), tiebreak: {} });
  });

  const list = entries();
  root.querySelectorAll<HTMLLIElement>("ol.order li").forEach((li) => {
    const entry = list.find((e) => e.id === li.dataset.id);
    if (!entry) return;
    const input = li.querySelector<HTMLInputElement>("input.init")!;
    const commit = () => {
      const init = { ...state.init };
      const value = input.value.trim();
      if (value === "") delete init[entry.id];
      else if (Number.isFinite(Number(value))) init[entry.id] = Math.trunc(Number(value));
      else return;
      if (init[entry.id] !== state.init[entry.id]) void save({ init, tiebreak: withoutTie(entry.id) });
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
    li.querySelector(".name")?.addEventListener("click", () => void selectTokens(entry));
    li.querySelector(".reroll")?.addEventListener("click", () =>
      void save({ init: { ...state.init, [entry.id]: rollD20() + entry.mod }, tiebreak: withoutTie(entry.id) }),
    );
    const moveTie = (dir: -1 | 1) => {
      const tiebreak = moveInTie(list, state, entry.id, dir);
      if (tiebreak) void save({ tiebreak });
    };
    li.querySelector(".move-up")?.addEventListener("click", () => moveTie(-1));
    li.querySelector(".move-down")?.addEventListener("click", () => moveTie(1));
    li.querySelector(".hold")?.addEventListener("click", () => void toggleHeld(entry));
    li.querySelector(".skull")?.addEventListener("click", () => void markDowned(entry));
    li.querySelector(".remove")?.addEventListener("click", () => {
      if (theatre.active || confirmBin === entry.id) {
        confirmBin = null;
        void removeFromCombat(entry, list);
        return;
      }
      // On a map this deletes the token, so it takes two clicks.
      confirmBin = entry.id;
      render();
      setTimeout(() => {
        if (confirmBin === entry.id) {
          confirmBin = null;
          render();
        }
      }, 3000);
    });
    li.querySelector(".rename")?.addEventListener("click", () => {
      editingName = entry.id;
      render();
      root.querySelector<HTMLInputElement>(`li[data-id="${CSS.escape(entry.id)}"] .name-input`)?.select();
    });
    const nameInput = li.querySelector<HTMLInputElement>(".name-input");
    if (nameInput) {
      nameInput.focus();
      let done = false;
      const finish = (keep: boolean) => {
        if (done) return;
        done = true;
        editingName = null;
        const display = nameInput.value.trim();
        nameInput.blur(); // a focused box holds the redraw back
        if (keep && display) void changeTheatre(updateCombatant(theatre, entry.id, { display }));
        else render();
      };
      nameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      });
      nameInput.addEventListener("blur", () => finish(true));
    }
    li.querySelector(".chip")?.addEventListener("click", () => {
      // Damage goes in with the statblock open: resistances and immunities are right there.
      const creature = creatureNameOf(entry);
      if (creature) channel.post({ type: "show", name: creature });
      editingHp = entry.id;
      hpError = "";
      render();
      root.querySelector<HTMLInputElement>(`li[data-id="${CSS.escape(entry.id)}"] .hp-input`)?.focus();
    });
    const hpInput = li.querySelector<HTMLInputElement>(".hp-input");
    if (hpInput) {
      const close = () => {
        editingHp = null;
        hpInput.blur();
        render();
      };
      hpInput.addEventListener("keydown", async (e) => {
        if (e.key === "Escape") close();
        if (e.key !== "Enter") return;
        if (await applyHpTo(entry, hpInput.value)) close();
        else {
          hpInput.select();
          root.querySelector(".error")?.remove();
          root.querySelector("ol.order")?.insertAdjacentHTML("beforebegin", `<div class="error">${esc(hpError)}</div>`);
        }
      });
      hpInput.addEventListener("blur", () => {
        if (editingHp === entry.id) {
          editingHp = null;
          setTimeout(render, 0);
        }
      });
    }
  });

  on("reconnect", () => channel.post({ type: "reconnect" }));
  on("banner-reconnect", () => channel.post({ type: "reconnect" }));
  on("refresh", () => channel.post({ type: "refresh-bestiary" }));
  on("save-port", () => {
    const port = Number((document.getElementById("port") as HTMLInputElement).value);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
    setPort(port);
    channel.post({ type: "reconnect" });
  });
}

// ------------------------------------------------------------ boot

render();
OBR.onReady(async () => {
  void followTheme();
  role = await OBR.player.getRole();
  // Installed copies may keep the manifest's old size; set it explicitly.
  void OBR.action.setWidth(360).catch(() => undefined);
  void OBR.action.setHeight(role === "GM" ? 560 : 320).catch(() => undefined);
  const applyRoom = (metadata: Record<string, unknown>) => {
    const next = readTheatre(metadata[THEATRE_KEY]);
    theatreOrder = (metadata[THEATRE_ORDER_KEY] as typeof theatreOrder) ?? null;
    if (role === "GM") {
      theatre = next;
      if (theatre.active) state = theatre.combat;
    }
    render();
  };
  const load = async () => {
    const metadata = await OBR.scene.getMetadata();
    sceneState = readCombat(metadata);
    state = theatre.active ? theatre.combat : sceneState;
    order = readOrder(metadata);
    if (role === "GM") items = await OBR.scene.items.getItems();
    render();
  };
  OBR.scene.onMetadataChange((metadata) => {
    sceneState = readCombat(metadata);
    if (!theatre.active) state = sceneState;
    order = readOrder(metadata);
    render();
  });
  // Theatre combat lives in the room, so it works with no map loaded.
  OBR.room.onMetadataChange(applyRoom);
  applyRoom(await OBR.room.getMetadata());
  OBR.scene.onReadyChange((ready) => ready && void load());
  if (role === "GM") {
    OBR.scene.items.onChange((next) => {
      items = next;
      render();
    });
    channel.post({ type: "get-status" });
    channel.post({ type: "get-parties" });
    channel.post({ type: "get-encounters" });
  }
  OBR.player.onChange((p) => {
    if (p.role !== role) {
      role = p.role;
      void load();
    }
  });
  if (await OBR.scene.isReady()) await load();
  await migrateGroupKeys();
  await syncPartyMembers();
});
