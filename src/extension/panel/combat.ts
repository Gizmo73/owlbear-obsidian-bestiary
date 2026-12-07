// Changing the fight: saving, theatre switch, HP, holding, skull, bin, turns.

import { applyHp, parseHpInput } from "../../shared/hp";
import { EMPTY_THEATRE, removeEntry, type TheatreState, updateCombatant } from "../../shared/theatre";
import { type CombatState, type Entry, publicOrder, rerollMonsters as rerollMonstersInit, rollD20, rollMissing as rollMissingInit, step } from "../../shared/turns";
import { clean, COMBAT_KEY, readCreature, THEATRE_KEY, THEATRE_ORDER_KEY, TOKEN_KEY } from "../common";
import OBR from "@owlbear-rodeo/sdk";
import { combatantOf, entries, render, ui } from "./store";
import { syncPartyMembers } from "./party";
import { channel } from "./bus";

export async function save(next: Partial<CombatState>) {
  // Before the map's state has been read the panel's state is a blank placeholder: writing it would wipe the round and every initiative.
  if (!ui.theatre.active && !ui.sceneLoaded) return;
  ui.state = { ...ui.state, ...next };
  if (ui.theatre.active) {
    ui.theatre = { ...ui.theatre, combat: ui.state };
    await writeTheatre();
  } else {
    // Unset fields (turn/party = null) are left out; reading fills them back in.
    await OBR.scene.setMetadata({ [COMBAT_KEY]: clean(ui.state) });
  }
  render();
}

/** Store the theatre combat in the room (no map needed) and publish what players see. */
export async function writeTheatre() {
  ui.theatre = { ...ui.theatre, rev: ui.theatre.rev + 1 };
  const published = publicOrder(entries(), ui.theatre.combat);
  await OBR.room.setMetadata({ [THEATRE_KEY]: clean(ui.theatre), [THEATRE_ORDER_KEY]: clean({ active: ui.theatre.active, ...published }) });
}

export async function changeTheatre(next: TheatreState) {
  ui.theatre = next;
  ui.state = next.combat;
  await writeTheatre();
  render();
}

/** Switch between the map's tokens and a list of statblocks and PCs. */
export async function setTheatre(on: boolean) {
  ui.theatre = { ...ui.theatre, active: on };
  ui.state = on ? ui.theatre.combat : ui.sceneState;
  ui.lastPartyApplied = false;
  await writeTheatre();
  render();
  await syncPartyMembers();
}

/** The bestiary name behind a monster row (the token's link, or the theatre's combatant). */
export function creatureNameOf(entry: Entry): string | null {
  if (ui.theatre.active) return combatantOf(entry)?.creature ?? null;
  const token = ui.items.find((i) => i.id === entry.tokens[0]?.id);
  return token ? (readCreature(token.metadata)?.name ?? null) : null;
}

/** Bring an entry to the front: its tokens selected on the map, or (theatre) its statblock opened. */
export async function selectTokens(entry: Entry | undefined) {
  if (ui.theatre.active) {
    const name = entry ? creatureNameOf(entry) : null;
    if (name) channel.post({ type: "show", name });
    return;
  }
  const ids = entry?.tokens.map((t) => t.id) ?? [];
  if (ids.length) await OBR.player.select(ids, true);
}

/** The fight on the other tab, if it's still running: only one of Map and Theatre runs at a time. */
function otherFightRunning(): string | null {
  const other = ui.theatre.active ? ui.sceneState : ui.theatre.combat;
  if (other.round <= 0) return null;
  return ui.theatre.active
    ? "The Map fight hasn't ended yet: press End on the Map tab before starting one here."
    : "The Theatre fight hasn't ended yet: press End on the Theatre tab before starting one here.";
}

export async function move(dir: 1 | -1) {
  const list = entries();
  if (ui.state.round === 0 && dir === 1) {
    const blocked = otherFightRunning();
    if (blocked) {
      ui.hpError = blocked;
      render();
      return;
    }
  }
  ui.hpError = "";
  const next = step(list, ui.state, dir);
  await save(next);
  await selectTokens(list.find((e) => e.id === next.turn));
}

export async function rollMissing() {
  await save({ init: rollMissingInit(entries(), ui.state.init, rollD20) });
}

/** Roll again for every monster; the PCs' typed rolls stay. */
export async function rerollMonsters() {
  await save(rerollMonstersInit(entries(), ui.state, rollD20));
}

/** 0.2.0 kept one roll / hold per creature ("m:goblin"); move them onto each token. */
export async function migrateGroupKeys() {
  if (ui.role !== "GM") return;
  const legacy = (id: string) => id.startsWith("m:");
  if (!Object.keys(ui.state.init).some(legacy) && !ui.state.held.some(legacy)) return;
  const init: Record<string, number> = {};
  for (const [id, value] of Object.entries(ui.state.init)) if (!legacy(id)) init[id] = value;
  const held = ui.state.held.filter((id) => !legacy(id));
  for (const e of entries()) {
    if (e.kind !== "monster") continue;
    if (e.init !== null) init[e.id] = e.init;
    if (e.held && !held.includes(e.id)) held.push(e.id);
  }
  const turn = ui.state.turn && legacy(ui.state.turn) ? (entries().find((e) => e.group === ui.state.turn)?.id ?? null) : ui.state.turn;
  await save({ init, held, turn });
}

/** In or out of the fight (turn order only; the token on the map isn't touched). */
export async function toggleHeld(entry: Entry) {
  const held = entry.held ? ui.state.held.filter((id) => id !== entry.id && id !== entry.group) : [...ui.state.held, entry.id];
  // Joining by hand ends the "held until revealed" wait; a token hidden by the skull comes back.
  if (entry.held && !ui.theatre.active && (ui.state.pending ?? []).includes(entry.id)) await setVisible(entry, true);
  await save(
    entry.held ? { held, pending: (ui.state.pending ?? []).filter((id) => id !== entry.id), downed: (ui.state.downed ?? []).filter((id) => id !== entry.id) } : { held },
  );
}

export async function setVisible(entry: Entry, visible: boolean) {
  const ids = entry.tokens.map((t) => t.id);
  if (ids.length) await OBR.scene.items.updateItems(ids, (drafts) => void drafts.forEach((d) => (d.visible = visible)));
}

/** Skull: out of the fight (and off the map) but kept, so the same token can come back later. */
export async function markDowned(entry: Entry) {
  const add = (ids?: string[]) => [...new Set([...(ids ?? []), entry.id])];
  if (ui.theatre.active) {
    await save({ held: add(ui.state.held), downed: add(ui.state.downed) });
    return;
  }
  await setVisible(entry, false);
  await save({ held: add(ui.state.held), pending: add(ui.state.pending), downed: add(ui.state.downed) });
}

/** Undo the skull: back in the fight (and visible again on a map), at full HP or as it was. */
export async function bringBack(entry: Entry, fullHp: boolean) {
  const rest = (ids?: string[]) => (ids ?? []).filter((id) => id !== entry.id && id !== entry.group);
  if (ui.theatre.active) {
    const c = combatantOf(entry);
    if (fullHp && c) ui.theatre = updateCombatant(ui.theatre, entry.id, { hp: c.maxHp });
  } else {
    if (fullHp) {
      await OBR.scene.items.updateItems(
        entry.tokens.map((t) => t.id),
        (drafts) => {
          for (const d of drafts) {
            const c = readCreature(d.metadata);
            if (c) d.metadata[TOKEN_KEY] = clean({ ...c, hp: c.maxHp });
          }
        },
      );
    }
    await setVisible(entry, true);
  }
  await save({ held: rest(ui.state.held), pending: rest(ui.state.pending), downed: rest(ui.state.downed) });
}

/** Lair action: a row at count 20 (one per fight). */
export async function addLair() {
  await save({ lair: true });
}

/** Acts twice a round, at counts 20 and 10 (a solo boss). */
export async function toggleTwice(entry: Entry) {
  const twice = ui.state.twice ?? [];
  await save({ twice: twice.includes(entry.id) ? twice.filter((id) => id !== entry.id) : [...twice, entry.id] });
}

/**
 * Bin: out of the fight for good. On a map the token is deleted too, when Owlbear lets us. The
 * fight's records for the token stay, so Owlbear's undo brings it back with its initiative and HP.
 */
export async function removeFromCombat(entry: Entry, all: Entry[]) {
  if (entry.kind === "event") {
    const gone = removeEntry({ ...EMPTY_THEATRE, combat: ui.state }, entry.id, all).combat;
    await save({ ...gone, lair: false });
    return;
  }
  if (ui.theatre.active) {
    await changeTheatre(removeEntry(ui.theatre, entry.id, all));
    return;
  }
  // Only the turn needs moving on; init, holds and marks stay for an undo.
  const turn = removeEntry({ ...EMPTY_THEATRE, combat: ui.state }, entry.id, all).combat.turn;
  try {
    await OBR.scene.items.deleteItems(entry.tokens.map((t) => t.id));
  } catch {
    ui.hpError = "Couldn't delete the token (is it locked?). It's out of the turn order; delete it by hand.";
  }
  if (turn !== ui.state.turn) await save({ turn });
}

/** A changed roll drops any hand-made position among ties. */
export function withoutTie(id: string): Record<string, number> {
  const tiebreak = { ...(ui.state.tiebreak ?? {}) };
  delete tiebreak[id];
  return tiebreak;
}

export async function applyHpTo(entry: Entry, value: string) {
  const op = parseHpInput(value);
  if (!op) {
    ui.hpError = "Try 7, +5, =20 or max 30";
    return false;
  }
  if (ui.theatre.active) {
    const c = combatantOf(entry);
    if (c) await changeTheatre(updateCombatant(ui.theatre, entry.id, applyHp(c, op)));
    ui.hpError = "";
    return true;
  }
  const ids = entry.tokens.map((t) => t.id);
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      const c = readCreature(d.metadata);
      if (c) d.metadata[TOKEN_KEY] = clean({ ...c, ...applyHp(c, op) });
    }
  });
  ui.hpError = "";
  return true;
}
