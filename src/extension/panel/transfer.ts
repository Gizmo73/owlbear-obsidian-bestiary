// Moving a Theatre fight onto the open map: creature tokens with their HP, initiative and turn,
// the party's tokens, and then the Theatre list is cleared.

import OBR from "@owlbear-rodeo/sdk";
import { clearTheatre, combatForMap, type Combatant } from "../../shared/theatre";
import { tokenEntryId, withoutNumber } from "../../shared/turns";
import { describeError } from "../assets";
import { COMBAT_KEY, TOKEN_KEY, clean, readCreature, usedNumbers } from "../common";
import { insertCreatures } from "../insert";
import { channel } from "./bus";
import { writeTheatre } from "./combat";
import { bestiarySearch } from "./encounters";
import { insertPartyOnMap } from "./party";
import { render, ui } from "./store";

/** "Creature 3" is only what the list calls a creature until it's renamed. */
const isDefaultName = (display: string) => /^Creature \d+$/i.test(display.trim());

/** The "Move to the map" button; only on the Theatre tab, and only with something in the list. */
export function transferHtml(): string {
  const t = ui.theatre;
  if (!t.active || (!t.combatants.length && !t.pcs.length)) return "";
  const ready = ui.sceneLoaded && !ui.transferring;
  const title = !ui.sceneLoaded
    ? "Open the scene first"
    : ui.confirmTransfer
      ? "Click again to move everything onto this map and clear the Theatre list"
      : "Put the Theatre fight on the open map";
  return `<div class="bar">
      <button id="transfer" type="button" class="${ui.confirmTransfer ? "danger confirm" : ""}" ${ready ? "" : "disabled"} title="${title}">${
        ui.transferring ? "Moving…" : ui.confirmTransfer ? "Move?" : "Move to the map"
      }</button>
    </div>
    <div class="help">Open and tidy the scene first: creatures arrive with their HP and initiative, the party is placed, the turn carries over, and this list is cleared.</div>`;
}

/** Everything the Theatre fight is, onto the map. Leaves the Theatre untouched if it can't be done whole. */
export async function transferToMap() {
  const t = ui.theatre;
  if (!t.active || ui.transferring || ui.inserting || ui.insertingEncounter) return;
  if (!ui.sceneLoaded) {
    ui.encounterNotice = "Open a scene first.";
    return render();
  }
  if (ui.sceneState.round > 0) {
    ui.encounterNotice = "The Map fight hasn't ended yet: press End on the Map tab first.";
    return render();
  }
  const search = bestiarySearch();
  if (t.combatants.length && !search) {
    ui.encounterNotice = "Connect to Obsidian once so the bestiary is loaded, then move the fight.";
    return render();
  }

  ui.transferring = true;
  ui.encounterNotice = "";
  render();
  let placed: string[] = [];
  try {
    // The party first: PCs are named, so their initiative carries over as it is.
    if (t.pcs.length) {
      const { missing, error } = await insertPartyOnMap(t.pcs, false);
      if (missing.length || error) {
        ui.encounterNotice = `Nothing moved: ${missing.length ? `no token picked for ${missing.join(", ")}` : error}. The Theatre fight is unchanged.`;
        return;
      }
    }

    // Monsters, one group per creature; each token then gets its own HP, numbers and initiative.
    const groups = new Map<string, Combatant[]>();
    for (const c of t.combatants) groups.set(c.creature, [...(groups.get(c.creature) ?? []), c]);
    for (const list of groups.values()) list.sort((a, b) => a.n - b.n);
    const before = await OBR.scene.items.getItems();
    const result = await insertCreatures(
      [...groups].map(([name, list]) => ({ name, count: list.length })),
      {
        search,
        art: ui.encounters?.art ?? {},
        saveArt: (art) => channel.post({ type: "save-creature-art", art }),
        hidden: false,
      },
    );
    placed = result.ids;
    if (result.skipped.length || result.pickerError !== undefined) {
      if (placed.length) await OBR.scene.items.deleteItems(placed);
      ui.encounterNotice = `Nothing moved: no token picked for ${result.skipped.join(", ") || "a creature"}. The Theatre fight is unchanged.`;
      return;
    }

    // Tokens come back in the order of the groups above.
    const byToken = new Map<string, Combatant>();
    let at = 0;
    for (const list of groups.values()) for (const c of list) byToken.set(result.ids[at++], c);
    const idMap = new Map([...byToken].map(([tokenId, c]) => [tokenEntryId(c.id), tokenEntryId(tokenId)]));
    const combat = combatForMap(t.combat, idMap);

    // Keep a creature's numbers ("Goblin 3") unless the map already uses them.
    const numberFor = new Map<string, number>();
    for (const [name, list] of groups) {
      const canonical = search?.find(name)?.name ?? name;
      const used = new Set(usedNumbers(before, canonical));
      if (list.every((c) => !used.has(c.n)) && new Set(list.map((c) => c.n)).size === list.length) for (const c of list) numberFor.set(c.id, c.n);
    }
    const waiting = new Set(combat.held);
    await OBR.scene.items.updateItems(result.ids, (drafts) => {
      for (const d of drafts) {
        const c = byToken.get(d.id);
        const cur = readCreature(d.metadata);
        if (!c || !cur) continue;
        // A name given in the list becomes the token's name plate (the map adds the number, as for any renamed token).
        const label = isDefaultName(c.display) ? undefined : withoutNumber(c.display.trim());
        d.metadata[TOKEN_KEY] = clean({ ...cur, hp: c.hp, maxHp: c.maxHp, ac: c.ac ?? cur.ac, init: c.mod, n: numberFor.get(c.id) ?? cur.n, ...(label ? { label } : {}) });
        if (waiting.has(tokenEntryId(d.id))) d.visible = false; // downed or not yet in the fight
      }
    });
    await OBR.scene.setMetadata({ [COMBAT_KEY]: clean(combat) });

    ui.sceneState = combat;
    ui.theatre = clearTheatre({ ...t, active: false });
    ui.state = ui.sceneState;
    ui.lastPartyApplied = false;
    await writeTheatre();
    const monsters = t.combatants.length;
    ui.encounterNotice = `Moved ${monsters} creature${monsters === 1 ? "" : "s"}${t.pcs.length ? ` and ${t.pcs.join(", ")}` : ""} to the map. The Theatre list is cleared.`;
  } catch (err) {
    if (placed.length) await OBR.scene.items.deleteItems(placed).catch(() => undefined);
    ui.encounterNotice = `Couldn't move the fight: ${describeError(err)}. The Theatre fight is unchanged.`;
  } finally {
    ui.transferring = false;
    ui.confirmTransfer = false;
    render();
  }
}
