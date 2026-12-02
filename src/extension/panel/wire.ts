// Click and keyboard handlers for the GM panel (attached after each render).

import { clearTheatre, updateCombatant } from "../../shared/theatre";
import { moveInTie, rollD20 } from "../../shared/turns";
import { esc, loadIndex, setPort, setUnticked, setUseMaxHp } from "../common";
import { root, entries, render, ui } from "./store";
import { applyHpTo, changeTheatre, creatureNameOf, markDowned, move, removeFromCombat, rerollMonsters, rollMissing, save, selectTokens, setTheatre, toggleHeld, withoutTie } from "./combat";
import { choose, insertParty } from "./party";
import { addToTheatre, currentEncounter, insertEncounter, searchBestiary } from "./encounters";
import { channel } from "./bus";

export function wireGm() {
  const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener("click", fn);

  document.getElementById("party")?.addEventListener("change", (e) => void choose((e.target as HTMLSelectElement).value));
  document.querySelectorAll<HTMLInputElement>("input.pick-member").forEach((box) =>
    box.addEventListener("change", () => {
      if (!ui.state.party) return;
      const ticked = new Set([...document.querySelectorAll<HTMLInputElement>("input.pick-member:checked")].map((i) => i.value));
      setUnticked(ui.state.party, ui.state.members.filter((m) => !ticked.has(m)));
      for (const id of ["insert-party", "repick"]) (document.getElementById(id) as HTMLButtonElement | null)?.toggleAttribute("disabled", !ticked.size);
    }),
  );
  document.getElementById("theatre-mode")?.addEventListener("change", (e) => void setTheatre((e.target as HTMLInputElement).checked));
  on("clear-theatre", () => {
    if (!ui.confirmClear) {
      ui.confirmClear = true;
      render();
      setTimeout(() => {
        ui.confirmClear = false;
        render();
      }, 3000);
      return;
    }
    ui.confirmClear = false;
    ui.partyNotice = "";
    void changeTheatre(clearTheatre(ui.theatre));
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
    if (!ui.confirmRemove) {
      ui.confirmRemove = true;
      render();
      setTimeout(() => {
        ui.confirmRemove = false;
        render();
      }, 3000);
      return;
    }
    ui.confirmRemove = false;
    ui.encounterNotice = `Removed “${e.name}” from the list.`;
    ui.encounterId = null;
    channel.post({ type: "remove-encounter", id: e.id });
  });
  document.getElementById("encounter")?.addEventListener("change", (e) => {
    ui.encounterId = (e.target as HTMLSelectElement).value;
    ui.encounterNotice = "";
    render();
  });
  on("repick", () => void insertParty(true));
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

  document.querySelector("details.conn-details")?.addEventListener("toggle", (e) => (ui.connOpen = (e.target as HTMLDetailsElement).open));
  document.getElementById("max-hp")?.addEventListener("change", (e) => setUseMaxHp((e.target as HTMLInputElement).checked));
  on("roll", () => void rollMissing());
  on("reroll-all", () => void rerollMonsters());
  on("next", () => void move(1));
  on("prev", () => void move(-1));
  on("end", () => {
    if (!ui.confirmEnd) {
      ui.confirmEnd = true;
      render();
      setTimeout(() => {
        ui.confirmEnd = false;
        render();
      }, 4000);
      return;
    }
    ui.confirmEnd = false;
    // Monsters waiting hidden for a reveal stay held.
    const waiting = new Set(ui.state.pending ?? []);
    void save({ round: 0, turn: null, init: {}, held: ui.state.held.filter((id) => waiting.has(id)), tiebreak: {} });
  });

  const list = entries();
  root.querySelectorAll<HTMLLIElement>("ol.order li").forEach((li) => {
    const entry = list.find((e) => e.id === li.dataset.id);
    if (!entry) return;
    const input = li.querySelector<HTMLInputElement>("input.init")!;
    const commit = () => {
      const init = { ...ui.state.init };
      const value = input.value.trim();
      if (value === "") delete init[entry.id];
      else if (Number.isFinite(Number(value))) init[entry.id] = Math.trunc(Number(value));
      else return;
      if (init[entry.id] !== ui.state.init[entry.id]) void save({ init, tiebreak: withoutTie(entry.id) });
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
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
    li.querySelector(".remove")?.addEventListener("click", () => {
      if (ui.theatre.active || ui.confirmBin === entry.id) {
        ui.confirmBin = null;
        void removeFromCombat(entry, list);
        return;
      }
      // On a map this deletes the token, so it takes two clicks.
      ui.confirmBin = entry.id;
      render();
      setTimeout(() => {
        if (ui.confirmBin === entry.id) {
          ui.confirmBin = null;
          render();
        }
      }, 3000);
    });
    li.querySelector(".rename")?.addEventListener("click", () => {
      ui.editingName = entry.id;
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
        ui.editingName = null;
        const display = nameInput.value.trim();
        nameInput.blur(); // a focused box holds the redraw back
        if (keep && display) void changeTheatre(updateCombatant(ui.theatre, entry.id, { display }));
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
      ui.editingHp = entry.id;
      ui.hpError = "";
      render();
      root.querySelector<HTMLInputElement>(`li[data-id="${CSS.escape(entry.id)}"] .hp-input`)?.focus();
    });
    const hpInput = li.querySelector<HTMLInputElement>(".hp-input");
    if (hpInput) {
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
