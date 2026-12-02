// The panel's HTML.

import { type Party } from "../../shared/protocol";
import { hpBand } from "../../shared/hp";
import { type Entry, tiedWith } from "../../shared/turns";
import { esc, getPort, getUseMaxHp, loadIndex } from "../common";
import { ICON } from "./icons";
import { combatantOf, entries, findParty, selectedMembers, ui } from "./store";
import { encounterHtml } from "./encounters";

export function playerHtml(): string {
  const shown = ui.theatreOrder?.active ? ui.theatreOrder : ui.order;
  const list = shown?.entries ?? [];
  return `
    <header><h1>Initiative</h1>${shown && shown.round > 0 ? `<span class="round">Round ${shown.round}</span>` : ""}</header>
    ${
      list.length
        ? `<ol class="public">${list.map((e) => `<li class="${e.active ? "active" : ""}">${esc(e.name)}</li>`).join("")}</ol>`
        : `<p class="help">No turn ui.order yet.</p>`
    }`;
}

export function connDot(): string {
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

export function partyOptions(): string {
  const list = ui.parties?.parties ?? [];
  const opt = (p: Party) => `<option value="${esc(p.name)}" ${p.name === ui.state.party ? "selected" : ""}>${esc(p.name)}</option>`;
  return `<option value="" ${ui.state.party ? "" : "selected"}>No party</option>` + list.map(opt).join("");
}

export function rowHtml(e: Entry, index: number, all: Entry[]): string {
  const up = tiedWith(all, index, -1);
  const down = tiedWith(all, index, 1);
  const tie =
    up || down
      ? `<span class="tie">${up ? `<button class="icon move-up" type="button" title="Act before ${esc(all[index - 1].name)}">${ICON.up}</button>` : "<span></span>"}${
          down ? `<button class="icon move-down" type="button" title="Act after ${esc(all[index + 1].name)}">${ICON.down}</button>` : "<span></span>"
        }</span>`
      : `<span class="tie"></span>`;
  const cls = [e.kind, e.id === ui.state.turn && ui.state.round > 0 ? "active" : "", e.held ? "held" : ""]
    .filter(Boolean)
    .join(" ");
  const t = e.tokens[0];
  const hps =
    e.kind !== "monster"
      ? `<span class="tag">PC</span>`
      : ui.editingHp === e.id
        ? `<input class="hp-input" type="text" inputmode="numeric" placeholder="7 · +5 · =20" aria-label="Damage or heal ${esc(e.name)}">`
        : `<button class="chip ${hpBand({ hp: t.hp ?? 0, maxHp: t.maxHp ?? 1 })}" type="button" title="Damage or heal">${t.hp}/${t.maxHp}</button>`;
  const combatant = ui.theatre.active && e.kind === "monster" ? combatantOf(e) : undefined;
  const nameCell =
    ui.editingName === e.id
      ? `<input class="name-input" type="text" maxlength="40" value="${esc(combatant?.display ?? "")}" aria-label="Name players see for ${esc(e.name)}">`
      : `<button class="name" type="button" title="${ui.theatre.active ? `Open the statblock${combatant ? ` · players see “${esc(combatant.display)}”` : ""}` : "Select on the map"}">${esc(e.name)}</button>`;
  const monster = e.kind === "monster";
  const binConfirm = ui.confirmBin === e.id;
  const theatreButtons = `${
    monster && !e.held
      ? `<button class="icon skull" type="button" title="Downed: out of the turn ui.order and players' list${ui.theatre.active ? "" : ", token hidden (reveal it to reuse it)"}">${ICON.skull}</button>`
      : `<span class="icon-spacer"></span>`
  }${
    monster || ui.theatre.active
      ? `<button class="icon remove ${binConfirm ? "danger confirm" : ""}" type="button" title="${
          ui.theatre.active ? "Remove from the list" : binConfirm ? "Click again to delete the token" : "Remove from combat and delete the token"
        }">${binConfirm ? "Delete?" : ICON.trash}</button>`
      : `<span class="icon-spacer"></span>`
  }${ui.theatre.active ? (combatant ? `<button class="icon rename" type="button" title="Change the name players see">${ICON.pencil}</button>` : `<span class="icon-spacer"></span>`) : ""}`;
  return `
    <li class="${cls}${ui.theatre.active ? " theatre" : ""}" data-id="${esc(e.id)}">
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

export function gmHtml(): string {
  const list = entries();
  const started = ui.state.round > 0;
  const party = findParty(ui.state.party);
  const s = ui.status;
  return `
    <header><h1>Turn ui.order</h1>${connDot()}${started ? `<span class="round">Round ${ui.state.round}</span>` : ""}</header>
    ${
      s?.state === "offline"
        ? `<div class="banner">Not connected to Obsidian${s.error && !/not reachable/.test(s.error) ? `: ${esc(s.error)}` : ""}. Is Obsidian open with Owlbear Bestiary Bridge enabled? Linking, HP and turns still work. <button id="banner-reconnect" type="button">Reconnect</button></div>`
        : ""
    }
    <label class="opt" title="Run the fight as a list of statblocks and characters: no map or tokens needed"><input id="theatre-mode" type="checkbox" ${ui.theatre.active ? "checked" : ""}> Theatre of the mind</label>
    <div class="bar">
      <select id="party" aria-label="Party">${partyOptions()}</select>
      <button id="new-party" type="button" title="New party">New</button>
      ${party ? `<button id="edit-party" type="button" title="Edit party">Edit</button>` : ""}
    </div>
    ${ui.formOpen ? partyFormHtml() : ""}
    ${
      ui.state.members.length
        ? `<div class="members pick" title="Untick anyone who isn't playing: they're left out of Insert party">${ui.state.members
            .map(
              (m) =>
                `<label class="member"><input type="checkbox" class="pick-member" value="${esc(m)}" ${selectedMembers().includes(m) ? "checked" : ""}> ${esc(m)}</label>`,
            )
            .join("")}</div>
    <div class="bar">
      <button id="insert-party" type="button" title="${ui.theatre.active ? "Add the ticked characters to the list" : "Put the ticked characters' tokens on the map, linked"}" ${ui.inserting || !selectedMembers().length ? "disabled" : ""}>${ui.theatre.active ? "Add party" : "Insert party"}</button>
      ${ui.theatre.active ? "" : `<button id="repick" type="button" title="Choose the ticked characters' token images again" ${selectedMembers().length ? "" : "disabled"}>Re-pick tokens</button>`}
    </div>`
        : ""
    }
    ${ui.partyNotice ? `<div class="notice">${esc(ui.partyNotice)}</div>` : ""}
    ${ui.theatre.active ? theatreAddHtml() : ""}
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
      ${started || Object.keys(ui.state.init).length ? `<button id="end" type="button">${ui.confirmEnd ? "End combat?" : "End"}</button>` : ""}
    </div>
    ${ui.hpError ? `<div class="error">${esc(ui.hpError)}</div>` : ""}
    ${
      list.length
        ? `<ol class="order">${list.map(rowHtml).join("")}</ol>`
        : ui.theatre.active
          ? `<p class="help">Add creatures and characters above to build the ui.order. No map needed.</p>`
          : `<p class="help">Link tokens (right-click → <b>Statblock &amp; HP</b>) or insert a party to build the ui.order.</p>`
    }
    ${ui.theatre.active && (ui.theatre.combatants.length || ui.theatre.pcs.length) ? `<div class="bar"><button id="clear-theatre" type="button" class="${ui.confirmClear ? "danger confirm" : ""}" title="Empty the list (the party stays selected)">${ui.confirmClear ? "Clear the whole list?" : "Clear list"}</button></div>` : ""}
    <details class="conn-details" ${ui.connOpen ? "open" : ""}>
      <summary>Connection</summary>
      <p class="help">${
        s?.state === "connected"
          ? `Connected to “${esc(s.vault ?? "")}” · ${s.creatures ?? 0} creatures${s.syncedAt ? ` · synced ${new Date(s.syncedAt).toLocaleTimeString()}` : ""}${s.error ? `<br>${esc(s.error)}` : ""}${(s.protocol ?? 1) < 2 ? "<br>Update Owlbear Bestiary Bridge in Obsidian to use ui.parties." : ""}`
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
export function theatreAddHtml(): string {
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

export function partyFormHtml(): string {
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
