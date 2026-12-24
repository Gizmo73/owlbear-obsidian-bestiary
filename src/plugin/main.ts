// Owlbear Bestiary Bridge: draws `statblock` code blocks, keeps the bestiary, and lets the
// "Obsidian Bestiary" Owlbear Rodeo extension search it and open creatures in the Creature pane.
// The statblock half is Fantasy Statblocks' code (src/statblocks). While that plugin itself is still
// enabled this one leaves statblocks to it, and only does the Owlbear half.
// It also owns the campaign's combat data (players, parties, encounters, token
// images) and the `encounter` code block, so Initiative Tracker isn't needed.

import { App, Notice, Platform, Plugin, PluginSettingTab, Setting, debounce } from "obsidian";
import Statblocks, { type StatblockData } from "#statblocks";
import StatblockSettingTab from "#statblocks/settings";
import type { BridgeServer } from "./server";
import { DEFAULT_BACKUP_FOLDER, LayoutBackups } from "./layout-backups";
import { addLayoutBack, convertAbilityTables, layoutState, repairLayoutIds } from "../shared/layouts";
import { registerBestiaryView } from "./bestiary-view";
import { registerEncounters } from "./encounters";
import { openLayoutEditor, registerLayoutEditor } from "./layout-editor";
import {
  DEFAULT_PORT,
  EXTENSION_ORIGINS,
  PROTOCOL_VERSION,
  type BestiaryPayload,
  type EncountersPayload,
  type PartiesPayload,
  type Push,
  type Request,
  type ShowResult,
  type TokenArt,
  type Welcome,
} from "../shared/protocol";
import { indexVersion, toEntry, type BestiaryEntry } from "../shared/bestiary";
import {
  importInitiativeTracker,
  type InitiativeTrackerData,
  type Player,
  type StagedEncounter,
} from "../shared/encounter";
import { matchKey } from "../shared/names";

interface StatblocksApi {
  getBestiaryNames(): string[];
  getCreatureFromBestiary(name: string): Record<string, unknown> | null;
  getBestiary?(): Map<string, Record<string, unknown>>;
  isResolved(): boolean;
}

interface CreatureView {
  render(creature: unknown): Promise<void>;
  /** Where Fantasy Statblocks draws the statblock; emptied and refilled on every render. */
  statblockEl?: HTMLElement;
}

/** Fantasy Statblocks, where it's still installed as a plugin of its own. */
const FANTASY_STATBLOCKS = "obsidian-5e-statblocks";

interface StatblocksPlugin {
  creature_view?: CreatureView;
  openCreatureView?: () => Promise<CreatureView>;
}

declare global {
  interface Window {
    FantasyStatblocks?: StatblocksApi;
    /** For Fantasy Statblocks layout buttons: `OwlbearBridge.addToOwlbear(monster)`. */
    OwlbearBridge?: { addToOwlbear(creature: { name?: string } | string): void };
  }
}

interface Settings {
  port: number;
  showOnSelect: boolean;
  players: Player[];
  parties: { name: string; members: string[] }[];
  /** Each PC's token image in the GM's Owlbear library, for "Insert party". */
  tokenArt: Record<string, TokenArt>;
  /** Each creature's token image, for "Insert encounter" and "Add to Owlbear". */
  creatureArt: Record<string, TokenArt>;
  /** Encounters sent to Owlbear's list (or imported from Initiative Tracker). */
  encounters: StagedEncounter[];
  /** When Initiative Tracker's data was imported (0 = not yet). */
  importedFromInitiativeTracker: number;
  /** Creatures, layouts and options for statblocks (what Fantasy Statblocks keeps in its data.json). */
  statblocks: StatblockData | null;
  /** When Fantasy Statblocks' data was imported (0 = not yet). */
  importedFromFantasyStatblocks: number;
  /** Vault folder for layout backups. */
  layoutBackupFolder: string;
  /** The user has been told how to switch over from Fantasy Statblocks. */
  toldAboutStatblocks: boolean;
}

const freshSettings = (): Settings => ({
  port: DEFAULT_PORT,
  showOnSelect: true,
  players: [],
  parties: [],
  tokenArt: {},
  creatureArt: {},
  encounters: [],
  importedFromInitiativeTracker: 0,
  statblocks: null,
  importedFromFantasyStatblocks: 0,
  layoutBackupFolder: DEFAULT_BACKUP_FOLDER,
  toldAboutStatblocks: false,
});

type Plugins = { getPlugin(id: string): unknown; enabledPlugins: Set<string> };

export default class OwlbearBestiaryBridge extends Plugin {
  settings: Settings = freshSettings();
  private server: BridgeServer | null = null;
  private statusEl: HTMLElement | null = null;
  private clients = 0;
  private serverState: "starting" | "listening" | "failed" = "starting";
  private index: BestiaryEntry[] = [];
  private version = "";
  private byKey = new Map<string, string>();
  /** Whether this plugin draws `encounter` blocks (only when Initiative Tracker is off). */
  encounterBlocks = false;
  /** The statblock half; null while Fantasy Statblocks is still enabled and doing that job. */
  statblocks: Statblocks | null = null;
  private settingTab!: BridgeSettingTab;
  layoutBackups = new LayoutBackups({ app: this.app, backupFolder: () => this.settings.layoutBackupFolder });

  get plugins(): Plugins {
    return (this.app as unknown as { plugins: Plugins }).plugins;
  }

  get initiativeTrackerEnabled(): boolean {
    return this.plugins.enabledPlugins.has("initiative-tracker");
  }

  get connected(): boolean {
    return this.clients > 0;
  }

  async onload() {
    await this.readSettings();
    if (Platform.isDesktopApp) this.statusEl = this.addStatusBarItem();
    this.settingTab = new BridgeSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);

    const rebuild = debounce(() => this.rebuildIndex(true), 1500, true);
    for (const event of [
      "fantasy-statblocks:bestiary:resolved",
      "fantasy-statblocks:bestiary:updated",
      "fantasy-statblocks:loaded",
    ]) {
      // Fantasy Statblocks' own onUpdated() only fires once, so listen to its workspace events.
      this.registerEvent((this.app.workspace as unknown as WorkspaceEvents).on(event, rebuild));
    }

    await this.startStatblocks();
    registerEncounters(this);
    registerBestiaryView(this);
    registerLayoutEditor(this);

    window.OwlbearBridge = { addToOwlbear: (creature) => this.addToOwlbear(creature) };
    this.register(() => delete window.OwlbearBridge);

    this.addCommand({
      id: "import-initiative-tracker",
      name: "Import players, parties and saved encounters from Initiative Tracker",
      callback: () => void this.importFromInitiativeTracker(true),
    });

    this.app.workspace.onLayoutReady(async () => {
      if (!this.settings.importedFromInitiativeTracker) await this.importFromInitiativeTracker(false);
      this.rebuildIndex(false);
      void this.startServer();
    });
  }

  // ------------------------------------------------------------ statblocks

  get fantasyStatblocksEnabled(): boolean {
    return this.plugins.enabledPlugins.has(FANTASY_STATBLOCKS);
  }

  private async startStatblocks() {
    this.addCommand({
      id: "import-fantasy-statblocks",
      name: "Import layouts and saved creatures from Fantasy Statblocks",
      callback: () => void this.importFromFantasyStatblocks(true),
    });
    if (this.fantasyStatblocksEnabled) {
      if (!this.settings.toldAboutStatblocks) {
        this.settings.toldAboutStatblocks = true;
        await this.saveSettings();
        new Notice(
          "Owlbear Bestiary Bridge can now draw statblocks itself. To switch over, disable Fantasy Statblocks and restart Obsidian: your layouts and creatures are copied across.",
          15000,
        );
      }
      return;
    }
    if (!this.settings.importedFromFantasyStatblocks) await this.importFromFantasyStatblocks(false);
    const data = this.settings.statblocks;
    if (data?.layouts) {
      const repaired = repairLayoutIds(data);
      const before = layoutState(data);
      if (convertAbilityTables(data).length) {
        await this.layoutBackups.write(before, "before-change");
        await this.saveSettings();
      }
      if (repaired.length) console.info(`[owlbear-bestiary-bridge] layouts repaired: ${repaired.join("; ")}`);
    }
    this.statblocks = this.addChild(new Statblocks(this));
    await this.statblocks.start();
    await this.layoutBackups.startup(this.statblocks.settings);
  }

  loadStatblockData(): StatblockData | null {
    return this.settings.statblocks;
  }

  /** Open the settings at the list of layouts. */
  openLayoutSettings() {
    const { setting } = this.app as unknown as { setting: { open(): void; openTabById(id: string): void } };
    this.settingTab.page = "statblocks";
    setting.open();
    setting.openTabById(this.manifest.id);
    this.settingTab.containerEl.querySelector(".statblock-settings-layouts")?.scrollIntoView();
  }

  /** For the statblock settings. */
  editLayout(id: string) {
    void openLayoutEditor(this, id);
  }

  async saveStatblockData(data: StatblockData) {
    await this.layoutBackups.saving(data);
    this.settings.statblocks = data;
    await this.saveSettings();
  }

  /**
   * Copy Fantasy Statblocks' settings, layouts and saved creatures in, from its data.json (which stays
   * as it is). The first time everything is taken over; after that only what's missing is added.
   */
  async importFromFantasyStatblocks(manual: boolean) {
    const path = `${this.app.vault.configDir}/plugins/${FANTASY_STATBLOCKS}/data.json`;
    let source: StatblockData;
    try {
      if (!(await this.app.vault.adapter.exists(path))) {
        if (manual) new Notice("No Fantasy Statblocks data found to import.");
        return;
      }
      const raw = JSON.parse(await this.app.vault.adapter.read(path)) as Partial<StatblockData> | null;
      if (!raw || typeof raw !== "object") throw new Error("it is empty");
      source = { ...raw, layouts: raw.layouts ?? [], monsters: raw.monsters ?? [], defaultLayouts: raw.defaultLayouts ?? {} };
    } catch (err) {
      new Notice(`Fantasy Statblocks' data could not be imported: ${(err as Error).message}`, 10000);
      return;
    }
    if (manual && !this.statblocks) {
      new Notice("Disable Fantasy Statblocks and restart Obsidian first: its data is imported then.", 8000);
      return;
    }
    // As found, before anything is repaired or renamed.
    await this.layoutBackups.write(layoutState(source), "before-import");
    const repaired = repairLayoutIds(source, { adoptUnnamed: true });
    const ours = this.settings.statblocks;
    let layouts = source.layouts.length;
    let creatures = source.monsters.length;
    if (!ours) {
      this.settings.statblocks = source;
    } else {
      layouts = source.layouts.filter((l) => addLayoutBack(ours, l, "imported")).length;
      const have = new Set(ours.monsters.map(([name]) => name));
      const missing = source.monsters.filter(([name]) => !have.has(name));
      creatures = missing.length;
      if (this.statblocks) {
        this.statblocks.manager.initialize(ours);
        await this.statblocks.saveMonsters(missing.map(([, creature]) => creature));
      } else {
        ours.monsters.push(...missing);
      }
    }
    this.settings.importedFromFantasyStatblocks = Date.now();
    await this.saveSettings();
    const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
    new Notice(
      `Imported from Fantasy Statblocks: ${count(layouts, "layout")} and ${count(creatures, "saved creature")}.` +
        (repaired.length ? `\n\nSome layouts shared an ID and were separated:\n${repaired.join("\n")}` : ""),
      15000,
    );
  }

  async onunload() {
    await this.server?.close();
  }

  // ------------------------------------------------------------ server

  async startServer() {
    if (!Platform.isDesktopApp) return; // no Node, and no Owlbear to connect to
    await this.server?.close();
    this.serverState = "starting";
    this.renderStatus();
    const { startBridgeServer } = await import("./server"); // loads Node modules, so desktop only
    this.server = startBridgeServer({
      port: this.settings.port,
      allowedOrigins: EXTENSION_ORIGINS,
      version: this.manifest.version,
      onMessage: (msg, reply) => this.handle(msg, reply),
      onLog: (line) => console.debug(`[owlbear-bestiary-bridge] ${line}`),
      onClientsChanged: (n) => {
        this.clients = n;
        this.renderStatus();
      },
    });
    try {
      await this.server.listening;
      this.serverState = "listening";
    } catch (err) {
      this.serverState = "failed";
      const inUse = (err as NodeJS.ErrnoException).code === "EADDRINUSE";
      new Notice(
        inUse
          ? `Owlbear Bestiary Bridge: port ${this.settings.port} is in use. ` +
              `Close whatever is using it, or change the port in settings.`
          : `Owlbear Bestiary Bridge could not start: ${(err as Error).message}`,
        10000,
      );
    }
    this.renderStatus();
  }

  push(msg: Push) {
    this.server?.broadcast(msg);
  }

  private async handle(raw: Record<string, unknown>, reply: (msg: unknown) => void) {
    const id = typeof raw.id === "number" ? raw.id : -1;
    const req = raw as unknown as Request;
    try {
      const result = await this.respond(req);
      reply({ id, ok: true, result });
    } catch (err) {
      reply({ id, ok: false, error: (err as Error).message });
    }
  }

  private async respond(req: Request): Promise<unknown> {
    switch (req.kind) {
      case "hello": {
        const welcome: Welcome = {
          protocol: PROTOCOL_VERSION,
          vault: this.app.vault.getName(),
          bestiaryVersion: this.version,
          creatureCount: this.index.length,
          statblocksPlugin: !!window.FantasyStatblocks,
        };
        return welcome;
      }
      case "getBestiary": {
        if (!this.index.length) this.rebuildIndex(false);
        const payload: BestiaryPayload = {
          version: this.version,
          vault: this.app.vault.getName(),
          creatures: this.index,
        };
        return payload;
      }
      case "showCreature": {
        const result: ShowResult = { shown: this.settings.showOnSelect ? await this.showCreature(req.name) : null };
        return result;
      }
      case "getParties":
        return this.parties();
      case "saveParty":
        return this.saveParty(req.name, req.members);
      case "deleteParty":
        return this.deleteParty(req.name);
      case "saveTokenArt":
        return this.saveArt("tokenArt", req.art);
      case "getEncounters":
        return this.encountersPayload();
      case "removeEncounter":
        await this.removeEncounter(req.encounterId);
        return this.encountersPayload();
      case "saveEncounter":
        if (!req.encounter?.id || !Array.isArray(req.encounter.creatures) || !req.encounter.creatures.length) {
          throw new Error("that encounter has no creatures");
        }
        await this.stageEncounter(req.encounter);
        return this.encountersPayload();
      case "saveCreatureArt":
        return this.saveArt("creatureArt", req.art);
      default:
        throw new Error(`unknown request "${(req as { kind?: string }).kind}"`);
    }
  }

  // ------------------------------------------------------------ bestiary

  rebuildIndex(notify: boolean) {
    const api = window.FantasyStatblocks;
    if (!api || !api.isResolved()) return;
    const entries: BestiaryEntry[] = [];
    for (const name of api.getBestiaryNames()) {
      try {
        const entry = toEntry(api.getCreatureFromBestiary(name) ?? {});
        if (entry) entries.push(entry);
      } catch (err) {
        console.warn(`[owlbear-bestiary-bridge] skipped "${name}": ${(err as Error).message}`);
      }
    }
    const version = indexVersion(entries);
    if (version === this.version) return;
    this.index = entries;
    this.version = version;
    this.pane = null; // the bestiary changed: draw again next time
    this.byKey = new Map(entries.map((e) => [matchKey(e.name), e.name]));
    this.renderStatus();
    if (notify) this.push({ push: "bestiaryChanged", version, creatureCount: entries.length });
  }

  /** Exact bestiary name for a loosely written one ("kuo toa" -> "Kuo-Toa"). */
  bestiaryName(name: string): string | null {
    return this.byKey.get(matchKey(name)) ?? null;
  }

  /** Show a creature in the Creature pane, opening the pane if there isn't one. `reveal`: also bring it to the front. */
  async showCreature(name: string, reveal = false): Promise<string | null> {
    const api = window.FantasyStatblocks;
    const exact = api?.getBestiary?.().has(name) ? name : this.bestiaryName(name);
    if (!api || !exact) return null;
    const other = this.statblocks ? null : (this.plugins.getPlugin(FANTASY_STATBLOCKS) as StatblocksPlugin | null);
    let view: CreatureView | undefined = this.statblocks ? await this.statblocks.findCreatureView() : other?.creature_view;
    if (reveal) view = (await (this.statblocks ?? other)?.openCreatureView?.()) ?? view;
    // Already on screen: re-rendering would only flicker and lose the scroll position.
    if (this.paneShows(view, exact)) return exact;
    const creature = api.getBestiary?.().get(exact) ?? api.getCreatureFromBestiary(exact);
    view ??= await (this.statblocks ?? other)?.openCreatureView?.();
    if (!view) return null;
    await view.render(creature);
    const node = view.statblockEl?.firstElementChild;
    this.pane = node ? { name: exact, view, node } : null;
    return exact;
  }

  /** What we last drew in the Creature pane: the view and the element we drew, to tell if it's still there. */
  private pane: { name: string; view: CreatureView; node: Element } | null = null;

  /**
   * Is this creature still showing? Every render empties the pane and builds a new element, so the
   * element we saw is gone as soon as anyone (the pane's own search box, its close button) changes it.
   * Without `statblockEl` (a different Fantasy Statblocks version) this is always false: render as before.
   */
  private paneShows(view: CreatureView | undefined, name: string): boolean {
    const p = this.pane;
    return !!p && !!view && p.view === view && p.name === name && !!view.statblockEl && p.node.parentElement === view.statblockEl;
  }

  // ------------------------------------------------------------ players and parties

  parties(): PartiesPayload {
    const pcs = new Set<string>([
      ...this.settings.players.map((p) => p.name),
      ...this.settings.parties.flatMap((p) => p.members),
    ]);
    return {
      parties: this.settings.parties,
      pcs: [...pcs].sort((a, b) => a.localeCompare(b)),
      art: this.settings.tokenArt,
    };
  }

  private async saveParty(name: string, members: string[]): Promise<PartiesPayload> {
    const clean = name.trim();
    if (!clean) throw new Error("the party needs a name");
    const list = [...new Set(members.map((m) => m.trim()).filter(Boolean))];
    const existing = this.settings.parties.find((p) => p.name === clean);
    if (existing) existing.members = list;
    else this.settings.parties.push({ name: clean, members: list });
    for (const member of list) {
      if (!this.settings.players.some((p) => p.name === member)) this.settings.players.push({ name: member });
    }
    await this.saveSettings();
    this.push({ push: "partiesChanged" });
    return this.parties();
  }

  private async deleteParty(name: string): Promise<PartiesPayload> {
    this.settings.parties = this.settings.parties.filter((p) => p.name !== name);
    await this.saveSettings();
    this.push({ push: "partiesChanged" });
    return this.parties();
  }

  private async saveArt(key: "tokenArt" | "creatureArt", art: Record<string, TokenArt | null>) {
    const store = this.settings[key];
    for (const [name, value] of Object.entries(art)) {
      if (!name.trim()) continue;
      if (value && typeof value.image?.url === "string") store[name] = value;
      else delete store[name];
    }
    await this.saveSettings();
    if (key === "tokenArt") {
      this.push({ push: "partiesChanged" });
      return this.parties();
    }
    this.push({ push: "encountersChanged" });
    return this.encountersPayload();
  }

  // ------------------------------------------------------------ encounters

  encountersPayload(): EncountersPayload {
    return {
      encounters: [...this.settings.encounters].sort((a, b) => b.addedAt - a.addedAt),
      art: this.settings.creatureArt,
    };
  }

  isStaged(id: string): boolean {
    return this.settings.encounters.some((e) => e.id === id);
  }

  /** Add or update an encounter in Owlbear's list. */
  async stageEncounter(encounter: StagedEncounter) {
    this.settings.encounters = [...this.settings.encounters.filter((e) => e.id !== encounter.id), encounter];
    await this.saveSettings();
    this.push({ push: "encountersChanged" });
  }

  async removeEncounter(id: string) {
    this.settings.encounters = this.settings.encounters.filter((e) => e.id !== id);
    await this.saveSettings();
    this.push({ push: "encountersChanged" });
  }

  /** Called by the "Add to Owlbear" button in the statblock layout. */
  addToOwlbear(creature: { name?: string } | string) {
    const raw = typeof creature === "string" ? creature : creature?.name;
    const name = raw ? (this.bestiaryName(raw) ?? raw) : "";
    if (!name) return;
    if (!this.connected) {
      new Notice("Owlbear isn't connected: open your room with the Obsidian Bestiary extension.");
      return;
    }
    this.push({ push: "addCreature", name });
    new Notice(`Adding ${name} to Owlbear`);
  }

  // ------------------------------------------------------------ Initiative Tracker import

  private async initiativeTrackerData(): Promise<InitiativeTrackerData | null> {
    const live = (this.plugins.getPlugin("initiative-tracker") as { data?: InitiativeTrackerData } | null)?.data;
    if (live) return live;
    try {
      const path = `${this.app.vault.configDir}/plugins/initiative-tracker/data.json`;
      return JSON.parse(await this.app.vault.adapter.read(path)) as InitiativeTrackerData;
    } catch {
      return null;
    }
  }

  /** Copy Initiative Tracker's players, parties and saved encounters in. Never overwrites ours. */
  async importFromInitiativeTracker(manual: boolean) {
    const it = await this.initiativeTrackerData();
    if (!it) {
      if (manual) new Notice("No Initiative Tracker data found to import.");
      return;
    }
    const imported = importInitiativeTracker(it);
    const s = this.settings;
    const add = <T>(list: T[], items: T[], key: (t: T) => string) => {
      const have = new Set(list.map(key));
      const fresh = items.filter((i) => !have.has(key(i)));
      list.push(...fresh);
      return fresh.length;
    };
    const players = add(s.players, imported.players, (p) => p.name);
    const parties = add(s.parties, imported.parties, (p) => p.name);
    const encounters = add(s.encounters, imported.encounters, (e) => e.id);
    s.importedFromInitiativeTracker = Date.now();
    await this.saveSettings();
    if (players || parties || encounters || manual) {
      new Notice(
        `Owlbear Bestiary Bridge imported from Initiative Tracker: ${parties} parties, ${players} players, ${encounters} saved encounters.`,
        8000,
      );
    }
    this.push({ push: "partiesChanged" });
    this.push({ push: "encountersChanged" });
  }

  // ------------------------------------------------------------ status

  renderStatus() {
    if (!this.statusEl) return;
    let text: string;
    if (this.serverState === "failed") text = "Owlbear: not running";
    else if (this.clients > 0) text = `Owlbear: connected${this.clients > 1 ? ` (${this.clients})` : ""}`;
    else text = "Owlbear: waiting";
    this.statusEl.setText(text);
    this.statusEl.setAttr(
      "aria-label",
      `Owlbear Bestiary Bridge · 127.0.0.1:${this.settings.port} · ${this.index.length} creatures`,
    );
  }

  /** What data.json holds, to skip saves that would change nothing. */
  private onDisk = "";

  private async readSettings() {
    const data = (await this.loadData()) as Partial<Settings> | null;
    this.onDisk = JSON.stringify(data);
    this.settings = { ...freshSettings(), ...data };
  }

  /**
   * Only writes if something changed: starting up on one device mustn't rewrite the file, or an old
   * copy there could replace newer settings from another through sync.
   */
  async saveSettings() {
    const text = JSON.stringify(this.settings);
    if (text === this.onDisk) return;
    this.onDisk = text;
    await this.saveData(this.settings);
  }

  /** Obsidian calls this when data.json was changed by something else, such as sync from another device. */
  async onExternalSettingsChange() {
    const mine = this.settings.statblocks;
    await this.readSettings();
    if (this.statblocks) {
      if (this.settings.statblocks) {
        this.statblocks.settings = this.settings.statblocks;
        this.statblocks.manager.initialize(this.settings.statblocks);
        this.layoutBackups.remember(this.settings.statblocks);
      } else {
        this.settings.statblocks = mine;
      }
    }
    this.push({ push: "partiesChanged" });
    this.push({ push: "encountersChanged" });
  }
}

interface WorkspaceEvents {
  on(name: string, callback: () => void): import("obsidian").EventRef;
}

const LAYOUT_CALLBACK = "try { OwlbearBridge.addToOwlbear(monster); } catch (e) {}";

class BridgeSettingTab extends PluginSettingTab {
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
