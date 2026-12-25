// The plugin's settings: one page for Owlbear, one for statblocks (src/statblocks/settings).

import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import StatblockSettingTab from "#statblocks/settings";
import type OwlbearBestiaryBridge from "./main";
import { BUDGET_HELP, parseBudgets } from "../shared/difficulty";
import { DEFAULT_PORT } from "../shared/protocol";
import { NamedCharactersModal } from "./convert-notes";

const LAYOUT_CALLBACK = "try { OwlbearBridge.addToOwlbear(monster); } catch (e) {}";

export class BridgeSettingTab extends PluginSettingTab {
  page: "owlbear" | "statblocks" = "owlbear";
  private statblockTab: StatblockSettingTab | null = null;

  constructor(
    app: App,
    private plugin: OwlbearBestiaryBridge,
  ) {
    super(app, plugin);
  }

  display() {
    this.hide();
    const { containerEl } = this;
    containerEl.empty();
    const { statblocks } = this.plugin;
    if (!statblocks) {
      new Setting(containerEl)
        .setName("Statblocks")
        .setDesc(
          "Fantasy Statblocks is still enabled, so it draws your statblocks. Disable it and restart Obsidian to let this plugin do it: your layouts, settings and saved creatures are copied across.",
        );
      this.showOwlbear(containerEl);
      return;
    }
    const pages = new Setting(containerEl);
    for (const [page, label] of [["owlbear", "Owlbear"], ["statblocks", "Statblocks"]] as const) {
      pages.addButton((b) => {
        b.setButtonText(label).onClick(() => {
          this.page = page;
          this.display();
        });
        if (page === this.page) b.setCta();
      });
    }
    const pageEl = containerEl.createDiv();
    if (this.page === "owlbear") {
      this.showOwlbear(pageEl);
      return;
    }
    this.statblockTab = new StatblockSettingTab(this.app, statblocks);
    this.statblockTab.containerEl = pageEl;
    void this.statblockTab.display();
  }

  hide() {
    this.statblockTab?.hide();
    this.statblockTab = null;
  }

  private showOwlbear(containerEl: HTMLElement) {
    const s = this.plugin.settings;

    new Setting(containerEl)
      .setName("Show selected tokens in the Creature pane")
      .setDesc("When you select a linked token in Owlbear, open its statblock in the Creature pane.")
      .addToggle((t) =>
        t.setValue(s.showOnSelect).onChange(async (v) => {
          s.showOnSelect = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName("Encounters and parties").setHeading();
    new Setting(containerEl)
      .setName("Encounter blocks")
      .setDesc(
        this.plugin.encounterBlocks
          ? "This plugin shows `encounter` blocks with a Send to Owlbear button."
          : this.plugin.initiativeTrackerEnabled
            ? "Initiative Tracker is still enabled, so it draws `encounter` blocks. Disable it and restart Obsidian to get Send to Owlbear buttons. Meanwhile use the command “Send encounter under cursor to Owlbear”."
            : "Restart Obsidian to show `encounter` blocks with a Send to Owlbear button.",
      );
    const budgets = new Setting(containerEl).setName("Encounter budgets");
    const describe = () => {
      const parsed = parseBudgets(s.budgets);
      budgets.setDesc(
        typeof parsed === "string"
          ? parsed
          : parsed
            ? `In use: ${parsed.levels.size} levels. Encounter blocks show their difficulty for a party.`
            : "Fill these in from your book to show the difficulty of encounter blocks: a line for each level, then for minions and solo creatures.",
      );
    };
    describe();
    budgets.addTextArea((t) => {
      t.inputEl.rows = 8;
      t.inputEl.style.width = "100%";
      t.setPlaceholder(BUDGET_HELP)
        .setValue(s.budgets)
        .onChange(async (v) => {
          s.budgets = v;
          describe();
          await this.plugin.saveForEncounters();
        });
    });
    for (const party of s.parties) {
      new Setting(containerEl)
        .setName(`Level of ${party.name}`)
        .setDesc(party.members.join(", "))
        .addText((t) => {
          t.inputEl.type = "number";
          t.setValue(String(party.level ?? "")).onChange(async (v) => {
            const level = Math.trunc(Number(v));
            party.level = level >= 1 && level <= 20 ? level : undefined;
            await this.plugin.saveForEncounters();
          });
        });
    }
    new Setting(containerEl)
      .setName("Folders with NPCs")
      .setDesc("Creatures in a folder with one of these names are never suggested for an encounter. You can still pick them yourself. Separate the names with commas.")
      .addText((t) =>
        t.setValue(s.npcFolders).onChange(async (v) => {
          s.npcFolders = v;
          await this.plugin.saveForEncounters();
        }),
      );
    new Setting(containerEl)
      .setName("Named characters in other folders")
      .setDesc('A statblock with "npc: true" isn\'t suggested either. This adds it to the ones you name.')
      .addButton((b) => b.setButtonText("Mark…").onClick(() => new NamedCharactersModal(this.app, s.layoutBackupFolder).open()));
    new Setting(containerEl)
      .setName("Import from Initiative Tracker")
      .setDesc(
        `${s.parties.length} parties, ${s.players.length} players and ${s.encounters.length} encounters stored here. ` +
          "Importing again only adds what's missing.",
      )
      .addButton((b) =>
        b.setButtonText("Import").onClick(async () => {
          await this.plugin.importFromInitiativeTracker(true);
          this.display();
        }),
      );
    new Setting(containerEl)
      .setName("“Add to Owlbear” button for statblocks")
      .setDesc(
        "In your statblock layout, set an Action block's callback to this, and delete the old Initiative Tracker buttons.",
      )
      .addText((t) => {
        t.setValue(LAYOUT_CALLBACK).setDisabled(true);
        t.inputEl.style.width = "100%";
      })
      .addButton((b) =>
        b.setButtonText("Copy").onClick(async () => {
          await navigator.clipboard.writeText(LAYOUT_CALLBACK);
          new Notice("Copied");
        }),
      );

    new Setting(containerEl).setName("Connection").setHeading();
    new Setting(containerEl)
      .setName("Port")
      .setDesc(
        `Local port the Owlbear extension connects to (default ${DEFAULT_PORT}). ` +
          "If you change it, set the same port in the extension's panel in Owlbear.",
      )
      .addText((t) =>
        t.setValue(String(s.port)).onChange(async (v) => {
          const port = Number(v);
          if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
          s.port = port;
          await this.plugin.saveSettings();
        }),
      )
      .addButton((b) =>
        b.setButtonText("Restart").onClick(async () => {
          await this.plugin.startServer();
          new Notice(`Owlbear Bestiary Bridge listening on 127.0.0.1:${s.port}`);
        }),
      );
  }
}
