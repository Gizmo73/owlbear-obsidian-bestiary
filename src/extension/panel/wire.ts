// Click and keyboard handlers for the GM panel (attached after each render).

import { clearTheatre, renameCombatant } from "../../shared/theatre";
import { type Entry, moveInTie, rollD20 } from "../../shared/turns";
import { esc, setPort, setSectionOpen, setUnticked, setUseMaxHp } from "../common";
import { channel } from "./bus";
import {
  addLair,
  applyHpTo,
  bringBack,
  changeTheatre,
  creatureNameOf,
  markDowned,
  move,
  removeFromCombat,
  rerollMonsters,
  rollMissing,
  save,
  selectTokens,
  setTheatre,
  toggleHeld,
  toggleTwice,
  withoutTie,
} from "./combat";
import { addCreature, addTokenHtml, currentEncounter, encounterNamed, exactCreature, insertEncounter, saveHiddenAsEncounter, searchBestiary } from "./encounters";
import { choose, insertParty } from "./party";
import { transferToMap } from "./transfer";
import { entries, render, root, ui } from "./store";
import { wireTokens } from "./tokens";

const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener("click", fn);

/**
 * A button that asks before it acts: the first click arms it (the panel redraws it as a question),
 * a second click within `ms` goes ahead, and otherwise it quietly disarms.
 */
function twoClicks(isArmed: () => boolean, setArmed: (on: boolean) => void, ms: number, go: () => void) {
  if (isArmed()) {
    setArmed(false);
    go();
    return;
  }
  setArmed(true);
  render();
  setTimeout(() => {
    if (isArmed()) {
      setArmed(false);
      render();
    }
  }, ms);
}

export function wireGm() {
  wireTabsAndSections();
  wireParty();
  wireAdd();
  wireEncounters();
  wireTokens(root);
  wireInitiative();
  root.querySelectorAll<HTMLLIElement>("ol.order li").forEach(wireRow);
  wireConnection();
}

// ------------------------------------------------------------ tabs, collapsible sections, options

function wireTabsAndSections() {
  on("tab-map", () => ui.theatre.active && void setTheatre(false));
  on("tab-theatre", () => !ui.theatre.active && void setTheatre(true));
  document.querySelectorAll<HTMLDetailsElement>("details.sec").forEach((d) =>
    d.addEventListener("toggle", () => setSectionOpen(d.dataset.sec ?? "", d.open)),
  );
  document.getElementById("max-hp")?.addEventListener("change", (e) => setUseMaxHp((e.target as HTMLInputElement).checked));
}

// ------------------------------------------------------------ party

function wireParty() {
  document.getElementById("party")?.addEventListener("change", (e) => void choose((e.target as HTMLSelectElement).value));
  document.querySelectorAll<HTMLInputElement>("input.pick-member").forEach((box) =>
    box.addEventListener("change", () => {
      if (!ui.state.party) return;
      const ticked = new Set([...document.querySelectorAll<HTMLInputElement>("input.pick-member:checked")].map((i) => i.value));
      setUnticked(ui.state.party, ui.state.members.filter((m) => !ticked.has(m)));
      for (const b of document.querySelectorAll("#insert-party, .tok-several[data-for='party']")) b.toggleAttribute("disabled", !ticked.size);
    }),
  );
  on("insert-party", () => void insertParty());
  on("new-party", () => {
    ui.formOpen = { editing: null };
    ui.formDraft = null;
    ui.partyError = "";
    render();
  });
  on("edit-party", () => {
    ui.formOpen = { editing: ui.state.party };
    ui.formDraft = null;
    ui.partyError = "";
    render();
  });
  on("party-cancel", () => {
    ui.formOpen = null;
    ui.formDraft = null;
    render();
  });
  on("party-delete", () => {
    if (ui.formOpen?.editing) channel.post({ type: "delete-party", name: ui.formOpen.editing });
    ui.formOpen = null;
    ui.formDraft = null;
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
      ui.partyError = "Give the party a name";
      render();
      return;
    }
    const members = [...new Set([...checked, ...extra])];
    ui.savingParty = { name, members };
    channel.post({ type: "save-party", name, members });
  });
}

// ------------------------------------------------------------ add creature, encounters

function wireAdd() {
  const search = document.getElementById("add-search") as HTMLInputElement | null;
  if (!search) return;
  const count = document.getElementById("add-count") as HTMLInputElement;
  count.addEventListener("input", () => (ui.addCount = count.value));
  const fill = () => {
    ui.addName = search.value;
    const token = document.getElementById("add-token");
    if (token) {
      token.innerHTML = addTokenHtml();
      wireTokens(token);
    }
    const list = document.getElementById("add-matches");
    if (list) list.innerHTML = searchBestiary(search.value).map((c) => `<option value="${esc(c.name)}"></option>`).join("");
  };
  // Match first: a name that isn't exact is completed to the best match and shown, so nothing is added by surprise.
  const add = () => {
    const typed = search.value.trim();
    const exact = exactCreature(typed);
    if (!exact) {
      const best = searchBestiary(typed)[0];
      if (best) {
        search.value = best.name;
        fill();
        search.focus();
      }
      return;
    }
    const many = Math.max(1, Math.min(50, Math.trunc(Number(count.value)) || 1));
    search.value = "";
    count.value = ui.addCount = "1";
    fill();
    void addCreature(exact.name, many);
  };
  search.addEventListener("input", fill);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter") add();
  });
  on("add-go", add);
}

function wireEncounters() {
  on("insert-encounter", () => void insertEncounter());
  on("transfer", () =>
    twoClicks(
      () => ui.confirmTransfer,
      (v) => (ui.confirmTransfer = v),
      4000,
      () => void transferToMap(),
    ),
  );
  document.getElementById("save-name")?.addEventListener("input", (e) => {
    ui.saveName = (e.target as HTMLInputElement).value;
    ui.confirmOverwrite = null;
  });
  on("save-hidden", () => {
    const same = encounterNamed(ui.saveName);
    // A name that's already in the list asks before replacing it.
    if (!same) return void saveHiddenAsEncounter(ui.saveName);
    twoClicks(
      () => ui.confirmOverwrite === same.id,
      (v) => (ui.confirmOverwrite = v ? same.id : null),
      3000,
      () => void saveHiddenAsEncounter(ui.saveName, same),
    );
  });
  on("remove-encounter", () => {
    const e = currentEncounter();
    if (!e) return;
    twoClicks(
      () => ui.confirmRemove,
      (v) => (ui.confirmRemove = v),
      3000,
      () => {
        ui.encounterNotice = `Removed “${e.name}” from the list.`;
        ui.encounterId = null;
        channel.post({ type: "remove-encounter", id: e.id });
      },
    );
  });
  document.getElementById("encounter")?.addEventListener("change", (e) => {
    ui.encounterId = (e.target as HTMLSelectElement).value;
    ui.encounterNotice = "";
    render();
  });
}

// ------------------------------------------------------------ initiative controls

function wireInitiative() {
  on("roll", () => void rollMissing());
  on("lair", () => void addLair());
  on("reroll-all", () => void rerollMonsters());
  on("next", () => void move(1));
  on("prev", () => void move(-1));
  on("end", () =>
    twoClicks(
      () => ui.confirmEnd,
      (v) => (ui.confirmEnd = v),
      4000,
      () => {
        // Theatre: the fight is over, so the list goes with it (the party choice stays).
        if (ui.theatre.active) {
          ui.partyNotice = "";
          ui.encounterNotice = "";
          void changeTheatre(clearTheatre(ui.theatre));
          return;
        }
        // Map: monsters waiting hidden for a reveal stay held (and downed ones stay marked); the lair is gone.
        const waiting = new Set(ui.state.pending ?? []);
        void save({
          round: 0,
          turn: null,
          init: {},
          held: ui.state.held.filter((id) => waiting.has(id)),
          downed: (ui.state.downed ?? []).filter((id) => waiting.has(id)),
          tiebreak: {},
          lair: false,
        });
      },
    ),
  );
  on("clear-theatre", () =>
    twoClicks(
      () => ui.confirmClear,
      (v) => (ui.confirmClear = v),
      3000,
      () => {
        ui.partyNotice = "";
        void changeTheatre(clearTheatre(ui.theatre));
      },
    ),
  );
}

// ------------------------------------------------------------ one row of the order

function wireRow(li: HTMLLIElement) {
  const list = entries();
  const entry = list.find((e) => e.id === li.dataset.id);
  if (!entry) return;
  wireInit(li, entry);
  li.querySelector(".name")?.addEventListener("click", () => void selectTokens(entry));
  li.querySelector(".reroll")?.addEventListener("click", () =>
    void save({ init: { ...ui.state.init, [entry.id]: rollD20() + entry.mod }, tiebreak: withoutTie(entry.id) }),
  );
  const moveTie = (dir: -1 | 1) => {
    const tiebreak = moveInTie(list, ui.state, entry.id, dir);
    if (tiebreak) void save({ tiebreak });
  };
  li.querySelector(".move-up")?.addEventListener("click", () => moveTie(-1));
  li.querySelector(".move-down")?.addEventListener("click", () => moveTie(1));
  li.querySelector(".hold")?.addEventListener("click", () => void toggleHeld(entry));
  li.querySelector(".skull")?.addEventListener("click", () => void markDowned(entry));
  li.querySelector(".revive")?.addEventListener("click", () => twoClicks(() => ui.confirmRevive === entry.id, (v) => (ui.confirmRevive = v ? entry.id : null), 5000, () => undefined));
  const back = (fullHp: boolean) => {
    ui.confirmRevive = null;
    void bringBack(entry, fullHp);
  };
  li.querySelector(".revive-full")?.addEventListener("click", () => back(true));
  li.querySelector(".revive-keep")?.addEventListener("click", () => back(false));
  li.querySelector(".remove")?.addEventListener("click", () => {
    // On a map this deletes the token, so it takes two clicks; the list has nothing to lose.
    if (ui.theatre.active) void removeFromCombat(entry, list);
    else
      twoClicks(
        () => ui.confirmBin === entry.id,
        (v) => (ui.confirmBin = v ? entry.id : null),
        3000,
        () => void removeFromCombat(entry, list),
      );
  });
  wireMore(li, entry);
  wireHp(li, entry);
}

function wireInit(li: HTMLLIElement, entry: Entry) {
  const input = li.querySelector<HTMLInputElement>("input.init")!;
  input.addEventListener("change", () => {
    const init = { ...ui.state.init };
    const value = input.value.trim();
    if (value === "") delete init[entry.id];
    else if (Number.isFinite(Number(value))) init[entry.id] = Math.trunc(Number(value));
    else return;
    if (init[entry.id] !== ui.state.init[entry.id]) void save({ init, tiebreak: withoutTie(entry.id) });
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
  });
}

/** The ⋯ button opens a row's extra options: its name (Theatre) and "acts twice". */
function wireMore(li: HTMLLIElement, entry: Entry) {
  li.querySelector(".more")?.addEventListener("click", () => {
    ui.openMore = ui.openMore === entry.id ? null : entry.id;
    render();
    root.querySelector<HTMLInputElement>(`li[data-id="${CSS.escape(entry.id)}"] .name-input`)?.focus();
  });
  li.querySelector(".twice")?.addEventListener("change", () => void toggleTwice(entry));
  const nameInput = li.querySelector<HTMLInputElement>(".name-input");
  if (!nameInput) return;
  let done = false;
  const finish = (keep: boolean) => {
    if (done) return;
    done = true;
    const name = nameInput.value.trim();
    nameInput.blur(); // a focused box holds the redraw back
    if (keep && name !== entry.name) void changeTheatre(renameCombatant(ui.theatre, entry.id, name));
    else render();
  };
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") finish(true);
    if (e.key === "Escape") finish(false);
  });
  nameInput.addEventListener("blur", () => finish(true));
}

/** The HP chip opens a box for damage / heal / set; the statblock opens with it. */
function wireHp(li: HTMLLIElement, entry: Entry) {
  li.querySelector(".chip")?.addEventListener("click", () => {
    // Damage goes in with the statblock open: resistances and immunities are right there.
    const creature = creatureNameOf(entry);
    if (creature) channel.post({ type: "show", name: creature });
    ui.editingHp = entry.id;
    ui.hpError = "";
    render();
    root.querySelector<HTMLInputElement>(`li[data-id="${CSS.escape(entry.id)}"] .hp-input`)?.focus();
  });
  const hpInput = li.querySelector<HTMLInputElement>(".hp-input");
  if (!hpInput) return;
  const close = () => {
    ui.editingHp = null;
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
      root.querySelector("ol.order")?.insertAdjacentHTML("beforebegin", `<div class="error">${esc(ui.hpError)}</div>`);
    }
  });
  hpInput.addEventListener("blur", () => {
    if (ui.editingHp === entry.id) {
      ui.editingHp = null;
      setTimeout(render, 0);
    }
  });
}

// ------------------------------------------------------------ connection

function wireConnection() {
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
