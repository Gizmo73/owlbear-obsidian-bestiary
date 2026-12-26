// Parties in the settings: who is in them, and each character's level.

import { FuzzySuggestModal, Notice, Setting } from "obsidian";
import { toLevel, type CharacterNote } from "../shared/levels";
import type OwlbearBestiaryBridge from "./main";

class NoteModal extends FuzzySuggestModal<CharacterNote> {
  constructor(
    plugin: OwlbearBestiaryBridge,
    name: string,
    private choose: (note: CharacterNote) => void,
  ) {
    super(plugin.app);
    this.notes = plugin.characterNotes();
    this.setPlaceholder(`The note of ${name}`);
  }
  private notes: CharacterNote[];
  getItems() {
    return this.notes;
  }
  getItemText(note: CharacterNote) {
    return `${note.path.replace(/\.md$/, "")} (${note.className || "no class"})`;
  }
  onChooseItem(note: CharacterNote) {
    this.choose(note);
  }
}

export function drawParties(plugin: OwlbearBestiaryBridge, el: HTMLElement) {
  const { settings } = plugin;
  const draw = () => {
    el.empty();
    new Setting(el)
      .setName("Parties")
      .setDesc("Owlbear uses the same ones. Levels come from the class property of each character's note, such as “Rogue 4/Paladin 5”, if it's tagged “Character”, unless you type one here. Encounters go by the average.")
      .setHeading();
    for (const party of settings.parties) drawParty(party);

    let name = "";
    const create = () => run(() => plugin.addParty(name));
    new Setting(el).setName("New party").addText((t) => {
      t.setPlaceholder("Name").onChange((v) => void (name = v));
      t.inputEl.setAttribute("aria-label", "Name of the new party");
      onEnter(t.inputEl, create);
    }).addButton((b) => b.setButtonText("Create").onClick(create));

    const placed = new Set(settings.parties.flatMap((p) => p.members));
    const others = settings.players.filter((p) => !placed.has(p.name));
    if (others.length) {
      new Setting(el).setName("Not in a party").setDesc("Owlbear still offers these names for tokens.");
      for (const { name } of others) {
        new Setting(el).setName(name).setClass("obb-party-member")
          .addExtraButton((b) => b.setIcon("trash").setTooltip(`Delete ${name}`).onClick(() => run(() => plugin.deletePlayer(name))));
      }
    }
  };
  const run = async (change: () => Promise<void>) => {
    try {
      await change();
      draw();
    } catch (err) {
      new Notice((err as Error).message);
    }
  };

  const drawParty = (party: { name: string; members: string[]; level?: number }) => {
    let sure = false;
    new Setting(el)
      .setClass("obb-party")
      .addText((t) => {
        t.setValue(party.name);
        t.inputEl.setAttribute("aria-label", `Name of ${party.name}`);
        // When it's done, not for each letter.
        t.inputEl.addEventListener("change", () => {
          if (t.getValue().trim() !== party.name) void run(() => plugin.renameParty(party.name, t.getValue()));
        });
      })
      .addButton((b) =>
        b.setButtonText("Delete").setTooltip(`Delete ${party.name}`).onClick(() => {
          if (sure) return void run(() => plugin.removeParty(party.name));
          sure = true;
          b.setButtonText("Delete this party?").setWarning();
        }),
      );

    let without = false;
    for (const name of party.members) {
      const { level, typed, note } = plugin.levelOf(name);
      const found = note === "several" ? undefined : note;
      without ||= level === undefined;
      new Setting(el)
        .setClass("obb-party-member")
        .setName(name)
        .setDesc(
          note === "several" ? "Several notes have this name: choose one."
          : found && !found.level ? `${found.path.replace(/\.md$/, "")} has no class with a level, such as “Bard 9”. ${typed ? "The level is typed here." : "Add it there, or type a level here."}`
          : found ? `${found.className}, from ${found.path.replace(/\.md$/, "")}${typed ? `. You typed ${typed} instead.` : ""}`
          : typed ? "Typed here"
          : "No note found with this name and the tag “Character”",
        )
        .addText((t) => {
          t.inputEl.type = "number";
          t.inputEl.min = "1";
          t.inputEl.max = "20";
          t.inputEl.addClass("obb-level");
          t.inputEl.setAttribute("aria-label", `Level of ${name}`);
          t.setPlaceholder(String(found?.level ?? party.level ?? "–")).setValue(String(typed ?? ""));
          t.inputEl.addEventListener("change", () => void run(() => plugin.changePlayer(name, { level: toLevel(t.getValue()) })));
        })
        .addExtraButton((b) =>
          b.setIcon("file-search").setTooltip(`Choose the note of ${name}`).onClick(() => {
            if (!plugin.characterNotes().length) new Notice("No note has the tag “Character”.");
            else new NoteModal(plugin, name, (n) => void run(() => plugin.changePlayer(name, { note: n.path }))).open();
          }),
        )
        .addExtraButton((b) => b.setIcon("x").setTooltip(`Take ${name} out of ${party.name}`).onClick(() => run(() => plugin.setMembers(party.name, party.members.filter((m) => m !== name)))));
    }

    if (without) {
      new Setting(el)
        .setClass("obb-party-member")
        .setName("Level of the others")
        .setDesc("For everyone above without a level.")
        .addText((t) => {
          t.inputEl.type = "number";
          t.inputEl.addClass("obb-level");
          t.inputEl.setAttribute("aria-label", `Level of the others in ${party.name}`);
          t.setValue(String(party.level ?? ""));
          t.inputEl.addEventListener("change", () => {
            party.level = toLevel(t.getValue());
            void run(() => plugin.saveParties());
          });
        });
    }

    let added = "";
    const add = () => run(() => plugin.setMembers(party.name, [...party.members, ...added.split(",")]));
    new Setting(el)
      .setClass("obb-party-member")
      .addText((t) => {
        t.setPlaceholder("Add a character").onChange((v) => void (added = v));
        t.inputEl.setAttribute("aria-label", `Add a character to ${party.name}`);
        const list = t.inputEl.parentElement!.createEl("datalist");
        list.id = `obb-names-${settings.parties.indexOf(party)}`;
        const known = new Set([...settings.players.map((p) => p.name), ...plugin.characterNotes().map((n) => n.name)]);
        for (const name of [...known].sort()) if (!party.members.includes(name)) list.createEl("option").value = name;
        t.inputEl.setAttribute("list", list.id);
        onEnter(t.inputEl, add);
      })
      .addButton((b) => b.setButtonText("Add").setTooltip(`Add to ${party.name}`).onClick(add));
  };
  draw();
}

function onEnter(input: HTMLInputElement, act: () => unknown) {
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    input.dispatchEvent(new Event("change")); // what's typed counts, also before leaving the field
    act();
  });
}
