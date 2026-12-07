// Parties: choosing one and putting its characters on the map (or into the theatre list).

import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import { type TokenArt } from "../../shared/protocol";
import { artFromItem, buildToken, describeError, pickImages, plainText, toArt, tokenSize, viewCentre } from "../assets";
import { matchKey, nameCandidates } from "../../shared/names";
import { matchPicks, rowPositions } from "../../shared/party";
import { addPcs } from "../../shared/theatre";
import { getLastParty, labelOf, PC_KEY, readCreature, readPc, setLastParty } from "../common";
import { findParty, render, selectedMembers, ui } from "./store";
import { changeTheatre, save } from "./combat";
import { channel } from "./bus";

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
 * linked, if they're only named after the PC). Images come from the saved links in the vault;
 * any PC without one, or everyone with `repick`, is chosen in Owlbear's asset picker and
 * matched by name. Picked images that match nobody are placed unlinked.
 */
export async function insertParty(repick: boolean) {
  const members = selectedMembers();
  if (!members.length || ui.inserting) return;
  if (ui.theatre.active) {
    const next = addPcs(ui.theatre, members);
    const added = next.pcs.filter((p) => !ui.theatre.pcs.includes(p));
    ui.partyNotice = added.length ? `Added ${added.join(", ")}.` : "They're all in the list already.";
    await changeTheatre(next);
    return;
  }
  await insertPartyOnMap(members, repick);
}

/** Put these characters on the map, linked. Says who ended up without a token, and why if it failed outright. */
export async function insertPartyOnMap(members: string[], repick: boolean): Promise<{ missing: string[]; error: string }> {
  const outcome = { missing: [] as string[], error: "" };
  if (!members.length || ui.inserting) return outcome;
  ui.inserting = true;
  ui.partyNotice = "";
  try {
    const byKey = new Map(members.map((m) => [matchKey(m), m]));
    const present = new Set<string>();
    const toLink: { id: string; pc: string }[] = [];
    const art: Record<string, TokenArt> = { ...(ui.parties?.art ?? {}) };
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
    outcome.missing = missing;
    outcome.error = pickerError;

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
    ui.partyNotice = parts.length ? `${parts.join("; ")}.` : "Everyone's already on the map.";
  } catch (err) {
    ui.partyNotice = `Couldn't insert the party: ${describeError(err)}`;
    outcome.error = describeError(err);
  } finally {
    ui.inserting = false;
    render();
  }
  return outcome;
}
