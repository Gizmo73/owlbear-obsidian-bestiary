// Toolbar panel.
// GM: turn order (party, rolls, Start / Next / Previous, hold, click to select, HP) + connection details.
// Players: the turn order only (names and whose turn it is, never HP).
// The pieces live in ./panel: store (shared state), combat, party, encounters, views, wire.

import { readTheatre } from "../shared/theatre";
import { type ChannelMessage, readCombat, readOrder, setLastParty, THEATRE_KEY, THEATRE_ORDER_KEY } from "./common";
import OBR from "@owlbear-rodeo/sdk";
import { channel, onMessage } from "./panel/bus";
import { migrateGroupKeys, save } from "./panel/combat";
import { syncPartyMembers } from "./panel/party";
import { addResizeHandle, applyPanelWidth } from "./panel/resize";
import { root, render, setRenderer, ui } from "./panel/store";
import { dressTokens } from "./panel/tokens";
import { gmHtml, playerHtml } from "./panel/views";
import { wireGm } from "./panel/wire";
import { followTheme } from "./theme";

onMessage((msg: ChannelMessage) => {
  if (msg.type === "status") {
    ui.status = msg.status;
    render();
  } else if (msg.type === "encounters") {
    ui.encounters = msg.payload;
    if (msg.error) ui.encounterNotice = msg.error;
    void dressTokens();
    render();
  } else if (msg.type === "parties") {
    ui.parties = msg.parties;
    ui.partyError = msg.error ?? "";
    if (msg.error && !ui.formOpen) ui.partyNotice = msg.error;
    // Only the reply to our own save closes the form; other updates must not wipe what's typed.
    if (ui.savingParty) {
      const saved = ui.savingParty;
      ui.savingParty = null;
      if (!msg.error) {
        ui.formOpen = null;
        ui.formDraft = null;
        setLastParty(saved.name);
        ui.lastPartyApplied = false;
        void save({ party: saved.name, members: saved.members });
      }
    }
    void syncPartyMembers();
    void dressTokens();
    render();
  }
});

// ------------------------------------------------------------ rendering

let renderQueued = false;

function draw() {
  // Don't rebuild the list under the GM's fingers while they type a number.
  const active = document.activeElement as HTMLElement | null;
  // Checkboxes can't lose typed text, so only text boxes hold the redraw back.
  // The add box is kept as typed (and focused) so several creatures can be added in a row.
  const keep = active?.id === "add-search" ? (active as HTMLInputElement).value : null;
  if (keep === null && active && root.contains(active) && active.tagName === "INPUT" && (active as HTMLInputElement).type !== "checkbox") {
    renderQueued = true;
    return;
  }
  renderQueued = false;
  captureForm();
  root.innerHTML = ui.role === "GM" ? gmHtml() : playerHtml();
  if (ui.role === "GM") wireGm();
  if (keep !== null) {
    const box = document.getElementById("add-search") as HTMLInputElement | null;
    if (box) {
      box.value = keep;
      box.focus();
    }
  }
}

function captureForm() {
  const form = document.getElementById("party-form");
  if (!form) return;
  ui.formDraft = {
    name: (document.getElementById("party-name") as HTMLInputElement).value,
    checked: [...form.querySelectorAll<HTMLInputElement>(".member input:checked")].map((i) => i.value),
    extra: (document.getElementById("party-extra") as HTMLInputElement).value,
  };
}

document.addEventListener("focusout", () => setTimeout(() => renderQueued && draw(), 0));

// ------------------------------------------------------------ boot

setRenderer(draw);
render();
addResizeHandle();
OBR.onReady(async () => {
  void followTheme();
  ui.role = await OBR.player.getRole();
  // Installed copies may keep the manifest's old size; set it explicitly.
  void applyPanelWidth();
  void OBR.action.setHeight(ui.role === "GM" ? 560 : 320).catch(() => undefined);
  const applyRoom = (metadata: Record<string, unknown>) => {
    const next = readTheatre(metadata[THEATRE_KEY]);
    ui.theatreOrder = (metadata[THEATRE_ORDER_KEY] as typeof ui.theatreOrder) ?? null;
    // Our own earlier saves echo back after newer edits; only take what isn't older than what we hold.
    if (ui.role === "GM" && next.rev >= ui.theatre.rev) {
      ui.theatre = next;
      ui.state = next.active ? next.combat : ui.sceneState;
    }
    render();
  };
  const load = async () => {
    const metadata = await OBR.scene.getMetadata();
    ui.sceneState = readCombat(metadata);
    ui.sceneLoaded = true;
    ui.state = ui.theatre.active ? ui.theatre.combat : ui.sceneState;
    ui.order = readOrder(metadata);
    if (ui.role === "GM") {
      ui.items = await OBR.scene.items.getItems();
      void dressTokens();
    }
    render();
  };
  OBR.scene.onMetadataChange((metadata) => {
    ui.sceneState = readCombat(metadata);
    if (!ui.theatre.active) ui.state = ui.sceneState;
    ui.order = readOrder(metadata);
    render();
  });
  // Theatre combat lives in the room, so it works with no map loaded.
  OBR.room.onMetadataChange(applyRoom);
  applyRoom(await OBR.room.getMetadata());
  OBR.scene.onReadyChange((ready) => {
    if (ready) void load();
    else ui.sceneLoaded = false;
  });
  if (ui.role === "GM") {
    OBR.scene.items.onChange((next) => {
      ui.items = next;
      void dressTokens();
      render();
    });
    channel.post({ type: "get-status" });
    channel.post({ type: "get-parties" });
    channel.post({ type: "get-encounters" });
  }
  OBR.player.onChange((p) => {
    if (p.role !== ui.role) {
      ui.role = p.role;
      void load();
    }
  });
  if (await OBR.scene.isReady()) await load();
  await migrateGroupKeys();
  await syncPartyMembers();
});

