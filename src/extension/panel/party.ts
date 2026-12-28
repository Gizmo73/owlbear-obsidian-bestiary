// Parties: choosing one and putting its characters on the map (or into the theatre list).

import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { type TokenArt } from "../../shared/protocol";
import { artFromItem, buildToken, describeError, tokenSize, viewCentre } from "../assets";
import { matchKey, nameCandidates } from "../../shared/names";
import { rowPositions } from "../../shared/party";
import { addPcs } from "../../shared/theatre";
import { getLastParty, labelOf, PC_KEY, readCreature, readPc, setLastParty } from "../common";
import { findParty, render, selectedMembers, ui } from "./store";
import { changeTheatre, save } from "./combat";
import { hasOwnImage, placeholderArt } from "../placeholder";
import { artOf, remember } from "./tokens";

/** Keep the scene's member list in step with an edited party; apply the remembered party once. */
export async function syncPartyMembers() {
  if (ui.role !== "GM" || (!ui.theatre.active && !ui.sceneLoaded)) return; // boot runs this again once the scene is read
  if (ui.state.party) {
    const party = findParty(ui.state.party);
    if (party && JSON.stringify(party.members) !== JSON.stringify(ui.state.members)) await save({ members: party.members });
    return;
  }
  const last = getLastParty();
  if (!ui.lastPartyApplied && last && findParty(last)) {
    ui.lastPartyApplied = true;
    await choose(last);
  }
}

export async function choose(partyName: string) {
  const party = findParty(partyName);
  setLastParty(party ? party.name : null);
  await save({ party: party?.name ?? null, members: party?.members ?? [] });
}

/**
 * Put the chosen party's ticked PCs on the map, linked. PCs already on the map are skipped (and
 * linked, if they're only named after the PC). Any PC without an image gets a plain token.
 */
export async function insertParty() {
  const members = selectedMembers();
  if (!members.length || ui.inserting) return;
  if (ui.theatre.active) {
    const next = addPcs(ui.theatre, members);
    ui.partyNotice = "";
    await changeTheatre(next);
    return;
  }
  await insertPartyOnMap(members);
}

/** Put these characters on the map, linked. Returns what went wrong, if anything. */
export async function insertPartyOnMap(members: string[]): Promise<string> {
  let error = "";
  if (!members.length || ui.inserting) return error;
  ui.inserting = true;
  ui.partyNotice = "";
  try {
    const byKey = new Map(members.map((m) => [matchKey(m), m]));
    const present = new Set<string>();
    const toLink: { id: string; pc: string }[] = [];
    const art = artOf("pc");
    // PCs already on the map teach us their token, so next time they can be inserted.
    const saved: Record<string, TokenArt> = {};
    const learn = (m: string, item: Item) => {
      if (art[m] === undefined && hasOwnImage(item)) saved[m] = art[m] = artFromItem(item);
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

    remember("pc", saved);
    const placing = members.filter((m) => !present.has(m)).map((m) => ({ pc: m, art: art[m] ?? placeholderArt(m) }));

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
      const tokens = placing.map(({ pc, art: a }, i) => buildToken(a, spots[i], { [PC_KEY]: { name: pc } }));
      await OBR.scene.items.addItems(tokens);
    }
  } catch (err) {
    error = describeError(err);
    ui.partyNotice = `Couldn't insert the party: ${error}`;
  } finally {
    ui.inserting = false;
    render();
  }
  return error;
}
