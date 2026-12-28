// The panel's HTML.

import { type Party } from "../../shared/protocol";
import { hpBand } from "../../shared/hp";
import { type Entry, tiedWith } from "../../shared/turns";
import { esc, getPort, getUseMaxHp } from "../common";
import { ICON } from "./icons";
import { creatureNameOf } from "./combat";
import { combatantOf, entries, findParty, selectedMembers, ui } from "./store";
import { addCreatureHtml, encounterHtml } from "./encounters";
import { transferHtml } from "./transfer";
import { section } from "./section";
import { pcTarget, severalButton, tokenList, tokensHtml } from "./tokens";

export function playerHtml(): string {
  // Whichever fight is running (only one is): the theatre's list once it has started, else the map's.
  const shown = ui.theatreOrder && ui.theatreOrder.round > 0 ? ui.theatreOrder : ui.order;
  // Nothing before the fight starts: the GM is still setting up.
  const list = shown && shown.round > 0 ? shown.entries : [];
  return `
    <header><h1>Initiative</h1>${shown && shown.round > 0 ? `<span class="round">Round ${shown.round}</span>` : ""}</header>
    ${
      list.length
        ? `<ol class="public">${list.map((e) => `<li class="${e.active ? "active" : ""}">${esc(e.name)}</li>`).join("")}</ol>`
        : `<p class="help">No turn order yet.</p>`
    }`;
}

function connDot(): string {
  const s = ui.status;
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
  const list = ui.parties?.parties ?? [];
  const opt = (p: Party) => `<option value="${esc(p.name)}" ${p.name === ui.state.party ? "selected" : ""}>${esc(p.name)}</option>`;
  return `<option value="" ${ui.state.party ? "" : "selected"}>No party</option>` + list.map(opt).join("");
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
  const cls = [e.kind, e.id === ui.state.turn && ui.state.round > 0 ? "active" : "", e.held ? "held" : "", e.repeat ? "repeat" : ""]
    .filter(Boolean)
    .join(" ");
  const t = e.tokens[0];
  const monster = e.kind === "monster";
  const spacer = `<span class="icon-spacer"></span>`;
  const combatant = ui.theatre.active && monster && !e.repeat ? combatantOf(e) : undefined;
  const hps = !monster
    ? `<span class="tag">${e.kind === "event" ? "Lair" : "PC"}</span>`
    : ui.editingHp === e.id
      ? `<input class="hp-input" type="text" inputmode="numeric" placeholder="7 · +5 · =20" aria-label="Damage or heal ${esc(e.name)}">`
      : `<button class="chip ${hpBand({ hp: t.hp ?? 0, maxHp: t.maxHp ?? 1 })}" type="button" title="Damage or heal">${t.hp}/${t.maxHp}</button>`;
  const statblock = monster && !e.repeat ? creatureNameOf(e) : null;
  const standIn = statblock && e.name !== statblock && !e.name.startsWith(`${statblock} `) ? ` · statblock: ${esc(statblock)}` : "";
  const nameTip = e.kind === "event" ? "Acts on count 20" : ui.theatre.active ? `Open the statblock${standIn}` : `Select on the map${standIn}`;
  // A second turn is driven from its first: no buttons of its own except the HP chip.
  const own = !e.repeat;
  const binConfirm = ui.confirmBin === e.id;
  // Skull takes a monster out of the fight; once downed, this cell brings it back (full HP or as it was).
  const skullCell =
    monster && own && e.downed
      ? ui.confirmRevive === e.id
        ? `<span class="revive-pop"><button class="revive-full" type="button" title="Back in the fight and the token shown, at full HP">Full HP</button><button class="revive-keep" type="button" title="Back in the fight and the token shown, HP as it was">Keep HP</button></span>`
        : `<button class="icon revive" type="button" title="Bring back into the fight">${ICON.revive}</button>`
      : monster && own && !e.held
        ? `<button class="icon skull" type="button" title="Downed: out of the turn order and players' list${ui.theatre.active ? "" : ", token hidden (bring it back later)"}">${ICON.skull}</button>`
        : spacer;
  const binCell =
    own && (monster || e.kind === "event" || ui.theatre.active)
      ? `<button class="icon remove ${binConfirm ? "danger confirm" : ""}" type="button" title="${
          ui.theatre.active || e.kind === "event" ? "Remove from the list" : binConfirm ? "Click again to delete the token" : "Remove from combat and delete the token"
        }">${binConfirm ? "Delete?" : ICON.trash}</button>`
      : spacer;
  const moreCell = monster && own ? `<button class="icon more ${ui.openMore === e.id ? "on" : ""}" type="button" title="More: ${combatant ? "its name, " : ""}acts twice">${ICON.more}</button>` : spacer;
  const moreBox =
    ui.openMore === e.id && monster && own
      ? `<div class="more-box">
        ${combatant ? `<label title="Players see this name too. Empty it to go back to ${esc(combatant.creature)}.">Name <input class="name-input" type="text" maxlength="40" value="${esc(e.name)}" placeholder="${esc(combatant.creature)}" aria-label="Name for ${esc(e.name)}"></label>` : ""}
        <label class="opt" title="A solo boss takes a turn at count 20 and another at count 10, wherever it rolled"><input class="twice" type="checkbox" ${(ui.state.twice ?? []).includes(e.id) ? "checked" : ""}> Acts twice a round (counts 20 and 10)</label>
      </div>`
      : "";
  return `
    <li class="${cls}" data-id="${esc(e.id)}">
      <input class="init" type="number" inputmode="numeric" value="${e.init ?? ""}" placeholder="–" aria-label="Initiative for ${esc(e.name)}" ${e.fixed ? "disabled" : ""}>
      ${tie}
      <button class="name" type="button" title="${nameTip}">${esc(e.name)}</button>
      ${hps}
      ${monster && !e.fixed ? `<button class="icon reroll" type="button" title="Roll d20 ${e.mod >= 0 ? "+" : ""}${e.mod}">${ICON.dice}</button>` : spacer}
      ${
        own
          ? `<button class="icon hold" type="button" title="${
              e.held ? "Not in the fight yet (skipped, hidden from players' list): click to join" : "In the fight: click to hold back"
            }">${e.held ? ICON.eyeOff : ICON.eye}</button>`
          : spacer
      }
      ${skullCell}
      ${binCell}
      ${moreCell}
      ${moreBox}
    </li>`;
}

/** The Map / Theatre switch: which kind of fight the panel is running. Swords mark a fight that hasn't been ended. */
function tabsHtml(): string {
  const tab = (id: string, text: string, on: boolean, tip: string, round: number) => {
    const swords = round > 0 ? `<span class="fighting" role="img" aria-label="combat running">${ICON.swords}</span>` : "";
    const title = round > 0 ? `Combat is running here (round ${round}): press End on this tab to finish it` : tip;
    return `<button id="${id}" class="tab ${on ? "on" : ""}" role="tab" aria-selected="${on}" type="button" title="${title}">${text}${swords}</button>`;
  };
  return `<div class="tabs" role="tablist">${tab("tab-map", "Map", !ui.theatre.active, "Tokens on the map are the fight", ui.sceneState.round)}${tab(
    "tab-theatre",
    "Theatre",
    ui.theatre.active,
    "A list of statblocks and characters: no map or tokens needed",
    ui.theatre.combat.round,
  )}</div>`;
}

function partyHtml(): string {
  const party = findParty(ui.state.party);
  const theatre = ui.theatre.active;
  const ticked = selectedMembers();
  const box = (m: string) =>
    `<label class="member"><input type="checkbox" class="pick-member" value="${esc(m)}" ${ticked.includes(m) ? "checked" : ""}> ${esc(m)}</label>`;
  const tip = `Untick anyone who isn't playing: they're left out of ${theatre ? "Add party" : "Insert party"}`;
  const body = `<div class="bar">
      <select id="party" aria-label="Party">${partyOptions()}</select>
      <button id="new-party" type="button" title="New party">New</button>
      ${party ? `<button id="edit-party" type="button" title="Edit party">Edit</button>` : ""}
    </div>
    ${ui.formOpen ? partyFormHtml() : ""}
    ${
      ui.state.members.length
        ? `<div class="members pick ${theatre ? "" : "with-tokens"}" title="${tip}">${
            theatre ? ui.state.members.map(box).join("") : tokenList("party", ui.state.members.map(pcTarget), (t) => box(t.name))
          }</div>
    <div class="bar">
      <button id="insert-party" type="button" title="${theatre ? "Add the ticked characters to the list" : "Put the ticked characters' tokens on the map, linked"}" ${ui.inserting || !ticked.length ? "disabled" : ""}>${theatre ? "Add party" : "Insert party"}</button>
      ${theatre ? "" : severalButton("party", !!ticked.length)}
    </div>`
        : ""
    }`;
  return section("party", "Party", party ? party.name : "none chosen", body);
}

/** Options and the Obsidian connection, folded together at the bottom of the panel. */
function optionsHtml(): string {
  const s = ui.status;
  const maxHp = `<label class="opt" title="New creatures start on their highest possible HP (needs hit dice in the statblock) instead of the average"><input id="max-hp" type="checkbox" ${getUseMaxHp() ? "checked" : ""}> Max HP for new creatures${
    getUseMaxHp() && s?.state === "connected" && (s.protocol ?? 1) < 5 ? ` <span class="help">(update Owlbear Bestiary Bridge to use this)</span>` : ""
  }</label>`;
  const connection = `<div class="opt-conn">
      <div class="sec-sub">Connection</div>
      <p class="help conn-status">${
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
    </div>`;
  const hint = [getUseMaxHp() ? "Max HP on" : "", s?.state === "offline" ? "Not connected" : ""].filter(Boolean).join(" · ");
  return section("options", "Options", hint, maxHp + connection);
}

export function gmHtml(): string {
  const list = entries();
  const started = ui.state.round > 0;
  const theatre = ui.theatre.active;
  const s = ui.status;
  return `
    <header class="gm-head"><h1>Turn order</h1>${connDot()}${tabsHtml()}</header>
    ${
      s?.state === "offline"
        ? `<div class="banner">Not connected to Obsidian${s.error && !/not reachable/.test(s.error) ? `: ${esc(s.error)}` : ""}. Is Obsidian open with Owlbear Bestiary Bridge enabled? Linking, HP and turns still work. <button id="banner-reconnect" type="button">Reconnect</button></div>`
        : ""
    }
    ${partyHtml()}
    ${ui.partyNotice ? `<div class="notice">${esc(ui.partyNotice)}</div>` : ""}
    ${addCreatureHtml()}
    ${encounterHtml()}
    ${tokensHtml()}
    ${transferHtml()}
    ${ui.encounterNotice ? `<div class="notice">${esc(ui.encounterNotice)}</div>` : ""}
    <div class="section init-title">Initiative${started ? `<span class="round">Round ${ui.state.round}</span>` : ""}</div>
    <div class="bar init-bar">
      <button id="roll" type="button" title="Roll for monsters without a number">Roll</button>
      ${list.some((e) => e.kind === "monster" && e.init !== null) ? `<button id="reroll-all" type="button" title="Roll again for every monster (PC rolls stay)">Reroll</button>` : ""}
      ${started ? `<button id="prev" type="button" title="Previous turn">◀</button>` : ""}
      ${ui.state.lair ? "" : `<button id="lair" type="button" title="Add a lair action at count 20">Lair</button>`}
      <button id="next" class="primary" type="button">${started ? "Next ▶" : "Start"}</button>
      ${started || Object.keys(ui.state.init).length ? `<button id="end" type="button">${ui.confirmEnd ? "End combat?" : "End"}</button>` : ""}
    </div>
    ${ui.hpError ? `<div class="error">${esc(ui.hpError)}</div>` : ""}
    ${
      list.length
        ? `<ol class="order">${list.map(rowHtml).join("")}</ol>`
        : theatre
          ? `<p class="help">Add creatures and characters above to build the order. No map needed.</p>`
          : `<p class="help">Link tokens (right-click → <b>Statblock &amp; HP</b>) or insert a party to build the order.</p>`
    }
    ${theatre && (ui.theatre.combatants.length || ui.theatre.pcs.length) ? `<div class="bar"><button id="clear-theatre" type="button" class="${ui.confirmClear ? "danger confirm" : ""}" title="Empty the list (the party stays selected)">${ui.confirmClear ? "Clear the whole list?" : "Clear list"}</button></div>` : ""}
    ${optionsHtml()}`;
}

function partyFormHtml(): string {
  const editing = ui.formOpen?.editing ? findParty(ui.formOpen.editing) : undefined;
  const members = new Set(ui.formDraft?.checked ?? editing?.members ?? []);
  const known = [...new Set([...(ui.parties?.pcs ?? []), ...members])].sort((a, b) => a.localeCompare(b));
  return `
    <form id="party-form" class="party-form">
      <input id="party-name" type="text" placeholder="Party name" value="${esc(ui.formDraft?.name ?? editing?.name ?? "")}" ${editing ? "readonly" : ""}>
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
      <input id="party-extra" type="text" placeholder="More names, comma separated" value="${esc(ui.formDraft?.extra ?? "")}">
      ${ui.partyError ? `<div class="error">${esc(ui.partyError)}</div>` : ""}
      <div class="bar">
        <button type="submit" class="primary">Save</button>
        <button id="party-cancel" type="button">Cancel</button>
        ${editing ? `<button id="party-delete" type="button">Delete</button>` : ""}
      </div>
    </form>`;
}
