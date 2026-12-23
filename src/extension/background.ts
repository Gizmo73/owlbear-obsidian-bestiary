// Background page: runs for everyone in the room, but only does work for the GM.
// - keeps the connection to Obsidian, the cached bestiary index and parties
// - registers the right-click menu
// - draws GM-only HP labels and the turn ring
// - publishes the player-visible turn order (names only)
// - sends selected tokens to Obsidian's Creature pane

import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import { BestiarySearch } from "../shared/search";
import { matchKey, nameCandidates } from "../shared/names";
import type { StagedEncounter } from "../shared/encounter";
import type { EncountersPayload, PartiesPayload, TokenArt } from "../shared/protocol";
import { readTheatre, theatreOrder } from "../shared/theatre";
import { buildEntries, nameplate, nextNumbers, pruneGone, publicOrder, releaseRevealed, tokenEntryId, withoutNumber } from "../shared/turns";
import { BridgeClient } from "./bridge";
import { startLabels } from "./labels";
import { showRings } from "./rings";
import { describeError } from "./assets";
import { describeInsert, insertCreatures, listCreatures } from "./insert";
import {
  COMBAT_KEY,
  MENU_ID,
  THEATRE_KEY,
  THEATRE_ORDER_KEY,
  ORDER_KEY,
  TOKEN_KEY,
  asset,
  clean,
  makeWriteGuard,
  combatTokens,
  getPort,
  labelOf,
  loadEncounters,
  loadIndex,
  loadParties,
  openChannel,
  readCombat,
  readCreature,
  readOrder,
  readPc,
  saveEncounters,
  saveIndex,
  setLabel,
  saveParties,
  type BridgeStatus,
  type CachedIndex,
  type ChannelMessage,
} from "./common";

let status: BridgeStatus = { state: "connecting", port: getPort() };
let index: CachedIndex | null = loadIndex();
let search = index ? new BestiarySearch(index.creatures) : null;
let parties: PartiesPayload | null = loadParties();
let encounters: EncountersPayload | null = loadEncounters();
let bridge: BridgeClient | null = null;
let gmStarted = false;

const channel = openChannel(onChannel);

function setStatus(next: Partial<BridgeStatus>) {
  status = { ...status, ...next, port: getPort() };
  channel.post({ type: "status", status });
}

function onChannel(msg: ChannelMessage) {
  switch (msg.type) {
    case "get-status":
      channel.post({ type: "status", status });
      break;
    case "get-index":
      channel.post({ type: "index", index });
      break;
    case "reconnect":
      bridge?.reconnect();
      break;
    case "refresh-bestiary":
      void fetchBestiary();
      break;
    case "show":
      void showInObsidian(msg.name);
      break;
    case "get-parties":
      channel.post({ type: "parties", parties });
      void fetchParties();
      break;
    case "save-party":
      void partyRequest({ kind: "saveParty", name: msg.name, members: msg.members });
      break;
    case "delete-party":
      void partyRequest({ kind: "deleteParty", name: msg.name });
      break;
    case "save-art":
      void partyRequest({ kind: "saveTokenArt", art: msg.art }, 3);
      break;
    case "get-encounters":
      channel.post({ type: "encounters", payload: encounters });
      void fetchEncounters();
      break;
    case "remove-encounter":
      void encounterRequest({ kind: "removeEncounter", encounterId: msg.id });
      break;
    case "save-encounter":
      void encounterRequest({ kind: "saveEncounter", encounter: msg.encounter }, 6);
      break;
    case "save-creature-art":
      void encounterRequest({ kind: "saveCreatureArt", art: msg.art });
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------ Obsidian requests

async function fetchBestiary() {
  if (!bridge?.connected) return;
  try {
    const payload = await bridge.request({ kind: "getBestiary" }, 30000);
    index = { version: payload.version, vault: payload.vault, savedAt: Date.now(), creatures: payload.creatures };
    search = new BestiarySearch(index.creatures);
    saveIndex(index);
    channel.post({ type: "index-updated", version: index.version });
    setStatus({ creatures: index.creatures.length, syncedAt: index.savedAt });
  } catch (err) {
    setStatus({ error: `could not load bestiary: ${(err as Error).message}` });
  }
}

const bridgeHas = (protocol = 2) => !!bridge?.connected && (status.protocol ?? 1) >= protocol;

async function fetchParties() {
  if (!bridgeHas()) return;
  try {
    parties = await bridge!.request({ kind: "getParties" });
    saveParties(parties);
    channel.post({ type: "parties", parties });
  } catch {
    /* keep the cached list */
  }
}

async function partyRequest(
  req:
    | { kind: "saveParty"; name: string; members: string[] }
    | { kind: "deleteParty"; name: string }
    | { kind: "saveTokenArt"; art: Record<string, TokenArt | null> },
  protocol = 2,
) {
  if (!bridgeHas(protocol)) {
    const what = req.kind === "saveTokenArt" ? "remember party tokens" : "save parties";
    channel.post({
      type: "parties",
      parties,
      error: bridge?.connected ? `Update Owlbear Bestiary Bridge in Obsidian to ${what}` : `Connect to Obsidian to ${what}`,
    });
    return;
  }
  try {
    parties = await bridge!.request(req);
    saveParties(parties);
    channel.post({ type: "parties", parties });
  } catch (err) {
    channel.post({ type: "parties", parties, error: (err as Error).message });
  }
}

// ------------------------------------------------------------ encounters

async function fetchEncounters() {
  if (!bridgeHas(4)) return;
  try {
    encounters = await bridge!.request({ kind: "getEncounters" });
    saveEncounters(encounters);
    channel.post({ type: "encounters", payload: encounters });
  } catch {
    /* keep the cached list */
  }
}

async function encounterRequest(
  req:
    | { kind: "removeEncounter"; encounterId: string }
    | { kind: "saveEncounter"; encounter: StagedEncounter }
    | { kind: "saveCreatureArt"; art: Record<string, TokenArt | null> },
  protocol = 4,
) {
  if (!bridgeHas(protocol)) {
    channel.post({
      type: "encounters",
      payload: encounters,
      error: bridge?.connected ? "Update Owlbear Bestiary Bridge in Obsidian to use encounters"  : "Connect to Obsidian to change the encounter list",
    });
    return;
  }
  try {
    encounters = await bridge!.request(req);
    saveEncounters(encounters);
    channel.post({ type: "encounters", payload: encounters });
  } catch (err) {
    channel.post({ type: "encounters", payload: encounters, error: (err as Error).message });
  }
}

/** One at a time: each add starts from the list the one before it saved. */
let listing: Promise<unknown> = Promise.resolve();

function addToList(name: string, mapOpen: boolean): Promise<void> {
  const add = async () => {
    const before = readTheatre((await OBR.room.getMetadata())[THEATRE_KEY]);
    const { theatre, unknown } = listCreatures(before, [{ name, count: 1 }], search);
    if (unknown.length) {
      await OBR.notification.show(`${name} isn't in your bestiary, so it can't go in the Theatre list.`, "WARNING");
      return;
    }
    const next = { ...theatre, rev: before.rev + 1 };
    await OBR.room.setMetadata({ [THEATRE_KEY]: clean(next), [THEATRE_ORDER_KEY]: clean(theatreOrder(next)) });
    await OBR.notification.show(mapOpen ? `Added ${name} to the Theatre list.` : `No map is open, so ${name} went in the Theatre list.`, "SUCCESS");
  };
  const done = listing.then(add);
  listing = done.catch(() => undefined);
  return done;
}

/**
 * "Add to Owlbear" from a statblock in Obsidian, to the tab the GM is on: one hidden, linked token at
 * the view centre, or a row in the Theatre list. With no map open it's always the list.
 */
async function addCreature(name: string) {
  const mapOpen = await OBR.scene.isReady();
  if (theatreOn || !mapOpen) return addToList(name, mapOpen);
  const result = await insertCreatures([{ name, count: 1 }], {
    search,
    art: encounters?.art ?? {},
    saveArt: (art) => void encounterRequest({ kind: "saveCreatureArt", art }),
    hidden: true,
  });
  await OBR.notification.show(describeInsert(result, true), result.placed.length ? "SUCCESS" : "WARNING");
}

let lastShown = { name: "", at: 0 };

async function showInObsidian(name: string) {
  if (!bridge?.connected) return;
  // One render per creature per second at most, however many ways we got asked.
  const now = Date.now();
  if (lastShown.name === name && now - lastShown.at < 1000) return;
  lastShown = { name, at: now };
  try {
    await bridge.request({ kind: "showCreature", name });
  } catch {
    /* Obsidian busy or gone; nothing useful to tell the GM mid-click */
  }
}

// ------------------------------------------------------------ selection -> Creature pane

let lastSelection = "";
/** Theatre of the mind is on: the map's tokens are ignored (no ring, no statblock on selecting). */
let theatreOn = false;

async function onSelection(ids: string[] | undefined) {
  const key = (ids ?? []).join(",");
  if (key === lastSelection) return;
  lastSelection = key;
  if (!ids?.length || theatreOn) return;
  const items = await OBR.scene.items.getItems(ids);
  const name = creatureNameFor(items);
  if (name) await showInObsidian(name);
}

/**
 * Linked monster token wins; otherwise a single unlinked character token whose name matches
 * a creature. PCs never open the Creature pane: not when linked to a PC, and not when the
 * token is named after a party member (even if a creature note shares the name).
 */
function creatureNameFor(items: Item[]): string | null {
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (c) return c.name;
  }
  const only = items.length === 1 ? items[0] : null;
  if (!only || only.layer !== "CHARACTER" || !search || readPc(only.metadata)) return null;
  const candidates = nameCandidates({ name: only.name, label: labelOf(only) });
  const pcKeys = new Set((parties?.pcs ?? []).map(matchKey));
  if (candidates.some((c) => pcKeys.has(matchKey(c)))) return null;
  for (const candidate of candidates) {
    const hit = search.find(candidate);
    if (hit) return hit.name;
  }
  return null;
}

// ------------------------------------------------------------ turn order: public list + ring

let combatQueued = false;

function queueCombatUpdate() {
  if (combatQueued) return;
  combatQueued = true;
  setTimeout(() => {
    combatQueued = false;
    void updateCombat().catch((err) => console.warn("[obsidian-bestiary] turn order update failed", err));
  }, 80);
}

/**
 * Every linked token gets a unique number per creature ("Goblin 2"). Tokens linked before
 * numbering existed get one, and copy-pasted tokens (which carry their original's number)
 * get the next free one; the lower token in the stack keeps the original number.
 * Returns true if it changed anything (the change event will run us again).
 */
const numberGuard = makeWriteGuard();
const plateGuard = makeWriteGuard();

async function fixNumbers(items: Item[]): Promise<boolean> {
  const byCreature = new Map<string, Item[]>();
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (c) byCreature.set(c.name, [...(byCreature.get(c.name) ?? []), item]);
  }
  const updates = new Map<string, number>();
  for (const list of byCreature.values()) {
    const seen = new Set<number>();
    const needs: Item[] = [];
    for (const item of [...list].sort((a, b) => a.zIndex - b.zIndex)) {
      const n = readCreature(item.metadata)!.n;
      if (n && !seen.has(n)) seen.add(n);
      else needs.push(item);
    }
    const fresh = nextNumbers(seen, needs.length);
    needs.forEach((item, i) => {
      if (numberGuard(item.id)) updates.set(item.id, fresh[i]);
    });
  }
  if (!updates.size) return false;
  await OBR.scene.items.updateItems([...updates.keys()], (drafts) => {
    for (const d of drafts) d.metadata[TOKEN_KEY] = clean({ ...readCreature(d.metadata)!, n: updates.get(d.id) });
  });
  return true;
}

/**
 * Players see the number in the token's name plate ("Goblin 2") when there are several of a
 * creature, so they can say which one they're attacking. The original label is kept in the
 * link and comes back when the token is alone again or unlinked. If the GM renames a numbered
 * token, the new name becomes its label (and still gets the number).
 * Returns true if it changed anything.
 */
async function syncNameplates(items: Item[]): Promise<boolean> {
  const siblings = new Map<string, number>();
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (c) siblings.set(c.name, (siblings.get(c.name) ?? 0) + 1);
  }
  const changes = new Map<string, { text: string; label: string }>();
  for (const item of items) {
    const c = readCreature(item.metadata);
    if (!c || !isImage(item)) continue;
    const current = item.text?.plainText ?? "";
    const renamed = c.shown !== undefined && current !== c.shown;
    const label = c.label === undefined ? current : renamed ? withoutNumber(current) : c.label;
    const text = nameplate(label, c.n, siblings.get(c.name) ?? 1);
    if ((text !== current || c.label !== label || c.shown !== text) && plateGuard(item.id)) changes.set(item.id, { text, label });
  }
  if (!changes.size) return false;
  await OBR.scene.items.updateItems([...changes.keys()], (drafts) => {
    for (const d of drafts) {
      const change = changes.get(d.id)!;
      if (isImage(d) && d.text) setLabel(d.text, change.text);
      d.metadata[TOKEN_KEY] = clean({ ...readCreature(d.metadata)!, label: change.label, shown: change.text });
    }
  });
  return true;
}

async function updateCombat() {
  if (!(await OBR.scene.isReady())) return;
  const items = await OBR.scene.items.getItems();
  if (await fixNumbers(items)) return;
  if (await syncNameplates(items)) return;
  const metadata = await OBR.scene.getMetadata();
  const state = readCombat(metadata);
  const { monsters, pcs } = combatTokens(items);
  // Monsters inserted hidden are held; revealing the token brings them into the fight.
  const released = releaseRevealed(state, new Map(monsters.map((t) => [tokenEntryId(t.id), t.visible])));
  if (released) {
    await OBR.scene.setMetadata({ [COMBAT_KEY]: clean({ ...state, ...released }) });
    return;
  }
  // Between fights, forget initiative and holds of tokens deleted from the map. During a fight they stay:
  // Owlbear's undo can bring a deleted token back, and it should return with its initiative.
  const pruned = state.round === 0 ? pruneGone(state, new Set(monsters.map((t) => tokenEntryId(t.id)))) : null;
  if (pruned) {
    await OBR.scene.setMetadata({ [COMBAT_KEY]: clean({ ...state, ...pruned }) });
    return;
  }
  const entries = buildEntries(monsters, pcs, state);

  const order = publicOrder(entries, state);
  if (JSON.stringify(order) !== JSON.stringify(readOrder(metadata))) {
    await OBR.scene.setMetadata({ [ORDER_KEY]: clean(order) });
  }

  const active = state.round > 0 && !theatreOn ? entries.find((e) => e.id === state.turn) : undefined;
  await showRings(active ? active.tokens.map((t) => t.id) : []);
}

// ------------------------------------------------------------ startup

async function createMenu() {
  await OBR.contextMenu.create({
    id: MENU_ID,
    icons: [
      {
        icon: asset("icon.svg"),
        label: "Statblock & HP",
        filter: { roles: ["GM"], every: [{ key: "layer", value: "CHARACTER" }] },
      },
    ],
    embed: { url: asset("menu.html"), height: 260 },
  });
}

function startGm() {
  if (gmStarted) return;
  gmStarted = true;
  bridge = new BridgeClient(getPort, {
    onConnecting: () => setStatus({ state: "connecting", error: undefined }),
    onConnected: (welcome) => {
      setStatus({
        state: "connected",
        protocol: welcome.protocol,
        vault: welcome.vault,
        creatures: index?.creatures.length ?? welcome.creatureCount,
        syncedAt: index?.savedAt,
        error: welcome.statblocksPlugin ? undefined : "Fantasy Statblocks isn't enabled in Obsidian",
      });
      if (!index || index.version !== welcome.bestiaryVersion || index.vault !== welcome.vault) void fetchBestiary();
      void fetchParties();
      void fetchEncounters();
    },
    onDisconnected: (error) => setStatus({ state: "offline", error }),
    onPush: (push) => {
      if (push.push === "bestiaryChanged" && push.version !== index?.version) void fetchBestiary();
      if (push.push === "partiesChanged") void fetchParties();
      if (push.push === "encountersChanged") void fetchEncounters();
      if (push.push === "addCreature") {
        void addCreature(push.name).catch((err) => {
          console.warn("[obsidian-bestiary] add failed", err);
          void OBR.notification.show(`Couldn't add ${push.name}: ${describeError(err)}`, "ERROR");
        });
      }
    },
  });
  bridge.start();
  startLabels();
  OBR.player.onChange((player) => void onSelection(player.selection));
  void OBR.player.getSelection().then(onSelection);
  const setTheatreOn = (metadata: Record<string, unknown>) => {
    const on = readTheatre(metadata[THEATRE_KEY]).active;
    if (on === theatreOn) return;
    theatreOn = on;
    queueCombatUpdate();
  };
  void OBR.room.getMetadata().then(setTheatreOn);
  OBR.room.onMetadataChange(setTheatreOn);
  OBR.scene.items.onChange(queueCombatUpdate);
  OBR.scene.onMetadataChange(queueCombatUpdate);
  OBR.scene.onReadyChange((ready) => ready && queueCombatUpdate());
  queueCombatUpdate();
}

OBR.onReady(async () => {
  await createMenu();
  if ((await OBR.player.getRole()) === "GM") startGm();
  else setStatus({ state: "player" });
  // A player promoted to GM mid-session picks it up without a reload.
  OBR.player.onChange((player) => {
    if (player.role === "GM") startGm();
  });
});
