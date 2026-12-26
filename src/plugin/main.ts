// Owlbear Bestiary Bridge: draws `statblock` code blocks, keeps the bestiary, and lets the
// "Obsidian Bestiary" Owlbear Rodeo extension search it and open creatures in the Creature pane.
// The statblock half is Fantasy Statblocks' code (src/statblocks). While that plugin itself is still
// enabled this one leaves statblocks to it, and only does the Owlbear half.
// It also owns the campaign's combat data (players, parties, encounters, token
// images) and the `encounter` code block, so Initiative Tracker isn't needed.

import { MarkdownView, Notice, Platform, Plugin, debounce } from "obsidian";
import Statblocks, { type StatblockData } from "#statblocks";
import type { BridgeServer } from "./server";
import { DEFAULT_BACKUP_FOLDER, LayoutBackups } from "./layout-backups";
import { addLayoutBack, convertAbilityTables, layoutState, renameSkillBlocks, repairLayoutIds } from "../shared/layouts";
import { registerStatblockButton } from "./statblock-button";
import { registerBestiaryView } from "./bestiary-view";
import { registerInsertStatblock } from "./insert-statblock";
import { registerEncounters } from "./encounters";
import { openLayoutEditor, registerLayoutEditor } from "./layout-editor";
import { BridgeSettingTab } from "./settings-tab";
import { BESTIARY_EVENTS, count, onWorkspace } from "./ui";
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
import { classLevel, isCharacter, noteFor, type CharacterNote } from "../shared/levels";
import { matchKey } from "../shared/names";
import { toCandidate, type Candidate } from "../shared/suggest";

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
  /** `level`: of members without one of their own. */
  parties: { name: string; members: string[]; level?: number }[];
  /** For encounter blocks that don't name a party. */
  encounterParty: string;
  /** The encounter budgets, as text (src/shared/difficulty.ts). */
  budgets: string;
  /** Tags of named characters, kept out of suggested encounters. Separated by commas. */
  npcTags: string;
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
  encounterParty: "",
  budgets: "",
  npcTags: "NPC, Deity",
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
  /** Draws the encounter blocks on screen again: a party, the budgets or a creature changed. */
  readonly encounterRedraws = new Set<() => void>();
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
    for (const event of [...BESTIARY_EVENTS, "fantasy-statblocks:loaded"]) this.registerEvent(onWorkspace(this.app, event, rebuild));

    await this.startStatblocks();
    this.watchCharacters();
    registerEncounters(this);
    registerBestiaryView(this);
    registerStatblockButton(this);
    registerInsertStatblock(this);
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
      const converted = [renameSkillBlocks(data), convertAbilityTables(data).length > 0].some(Boolean);
      if (converted) {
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
        return {
          protocol: PROTOCOL_VERSION,
          vault: this.app.vault.getName(),
          bestiaryVersion: this.version,
          creatureCount: this.index.length,
          statblocksPlugin: !!window.FantasyStatblocks,
        } satisfies Welcome;
      }
      case "getBestiary": {
        if (!this.index.length) this.rebuildIndex(false);
        return {
          version: this.version,
          vault: this.app.vault.getName(),
          creatures: this.index,
        } satisfies BestiaryPayload;
      }
      case "showCreature":
        return { shown: this.settings.showOnSelect ? await this.showCreature(req.name) : null } satisfies ShowResult;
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
    this.forEncounters = null;
    for (const redraw of this.encounterRedraws) redraw(); // (the version leaves out CR and role)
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

  /** A creature with everything it inherits; null if there's none, or the bestiary is still being read. */
  creature(name: string): Record<string, unknown> | null {
    try {
      return window.FantasyStatblocks?.getCreatureFromBestiary(this.bestiaryName(name) ?? name) ?? null;
    } catch {
      return null;
    }
  }

  private forEncounters: Candidate[] | null = null;
  /** The bestiary as the encounter builder needs it. */
  candidates(): Candidate[] {
    if (this.forEncounters) return this.forEncounters;
    const api = window.FantasyStatblocks;
    if (!api?.isResolved()) return [];
    const tagsOf = (path: unknown) => {
      const file = typeof path === "string" ? this.app.vault.getFileByPath(path) : null;
      return file && this.app.metadataCache.getFileCache(file)?.frontmatter?.tags;
    };
    const found: Candidate[] = [];
    for (const name of api.getBestiaryNames()) {
      const creature = this.creature(name);
      if (creature && toEntry(creature)) found.push(toCandidate(creature, tagsOf(creature.path), this.settings.npcTags));
    }
    return (this.forEncounters = found);
  }
  candidate(name: string): Candidate | undefined {
    const key = matchKey(name);
    return this.candidates().find((c) => matchKey(c.name) === key);
  }

  /** What's typed in a note that's open may not be in its file yet. */
  async saveOpenNote(path: string) {
    for (const { view } of this.app.workspace.getLeavesOfType("markdown")) {
      if (view instanceof MarkdownView && view.file?.path === path) await view.save();
    }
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

  /** Notes tagged `Character`; read again after one of them changes. */
  private characters: CharacterNote[] | null = null;
  characterNotes(): CharacterNote[] {
    return (this.characters ??= this.app.vault.getMarkdownFiles().flatMap((file) => {
      const own = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (!isCharacter(own?.tags)) return [];
      const aliases = [own?.aliases].flat().filter((a): a is string => typeof a === "string");
      return [{ path: file.path, name: file.basename, aliases, className: [own?.class ?? ""].flat().join("/"), level: classLevel(own?.class) }];
    }));
  }

  /** A character's level: typed in the settings, else from their note. */
  levelOf(name: string): { level?: number; typed?: number; note?: CharacterNote | "several" } {
    const player = this.settings.players.find((p) => p.name === name) ?? { name };
    const note = noteFor(player, this.characterNotes());
    return { typed: player.level, note, level: player.level ?? (note === "several" ? undefined : note?.level) };
  }

  private watchCharacters() {
    const changed = debounce(() => {
      this.characters = null;
      for (const redraw of this.encounterRedraws) redraw();
    }, 500, true);
    const { metadataCache, vault } = this.app;
    const known = (path: string) => !!this.characters?.some((c) => c.path === path);
    this.registerEvent(metadataCache.on("changed", (file, _text, cache) => {
      const own = (cache ?? metadataCache.getFileCache(file))?.frontmatter;
      if (known(file.path) || isCharacter(own?.tags)) changed();
    }));
    this.registerEvent(vault.on("rename", (file, old) => {
      const linked = this.settings.players.filter((p) => p.note === old);
      for (const player of linked) player.note = file.path;
      if (linked.length) void this.saveSettings();
      if (linked.length || known(old)) changed();
    }));
    this.registerEvent(vault.on("delete", (file) => {
      if (known(file.path)) changed();
    }));
    // Notes may have been read before Obsidian knew them all.
    const first = metadataCache.on("resolved", () => {
      metadataCache.offref(first);
      changed();
    });
    this.registerEvent(first);
  }

  /** Saves the parties, and tells Owlbear and the encounter blocks. */
  async saveParties() {
    await this.saveForEncounters();
    this.push({ push: "partiesChanged" });
  }

  async addParty(name: string) {
    this.freeName(name);
    await this.saveParty(name, []);
  }

  private freeName(name: string) {
    if (!name.trim()) throw new Error("The party needs a name.");
    if (this.settings.parties.some((p) => p.name === name.trim())) throw new Error(`There's a party called “${name.trim()}” already.`);
  }

  async renameParty(old: string, name: string) {
    this.freeName(name);
    const party = this.settings.parties.find((p) => p.name === old);
    if (!party) return;
    party.name = name.trim();
    if (this.settings.encounterParty === old) this.settings.encounterParty = party.name;
    for (const encounter of this.settings.encounters) if (encounter.party === old) encounter.party = party.name;
    await this.saveParties();
    this.push({ push: "encountersChanged" });
    new Notice(`Encounter blocks with “party: ${old}” need the new name.`, 8000);
  }

  async removeParty(name: string) {
    await this.deleteParty(name);
  }

  async setMembers(party: string, members: string[]) {
    await this.saveParty(party, members);
  }

  async changePlayer(name: string, change: { level?: number } | { note?: string }) {
    let player = this.settings.players.find((p) => p.name === name);
    if (!player) this.settings.players.push((player = { name }));
    Object.assign(player, change);
    await this.saveParties();
  }

  async deletePlayer(name: string) {
    this.settings.players = this.settings.players.filter((p) => p.name !== name);
    await this.saveParties();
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
    await this.saveParties();
    return this.parties();
  }

  private async deleteParty(name: string): Promise<PartiesPayload> {
    this.settings.parties = this.settings.parties.filter((p) => p.name !== name);
    await this.saveParties();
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

  staged(id: string): StagedEncounter | undefined {
    return this.settings.encounters.find((e) => e.id === id);
  }

  /** Save settings the encounter blocks show. */
  async saveForEncounters() {
    this.forEncounters = null;
    await this.saveSettings();
    for (const redraw of this.encounterRedraws) redraw();
  }

  async stageEncounter(encounter: StagedEncounter) {
    this.settings.encounters = [...this.settings.encounters.filter((e) => e.id !== encounter.id), encounter];
    await this.saveSettings();
    this.push({ push: "encountersChanged" });
  }

  /** The block got another name, which is part of its id: it stays the same entry in Owlbear's list. */
  async renameEncounter(id: string, now: { id: string; name: string }) {
    const sent = this.staged(id);
    if (!sent || id === now.id) return;
    this.settings.encounters = this.settings.encounters.filter((e) => e === sent || e.id !== now.id);
    Object.assign(sent, now);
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
        `Imported from Initiative Tracker: ${count(parties, "party")}, ${count(players, "player")} and ${count(encounters, "saved encounter")}.`,
        8000,
      );
    }
    this.push({ push: "partiesChanged" });
    this.push({ push: "encountersChanged" });
  }

  // ------------------------------------------------------------ status

  renderStatus() {
    if (!this.statusEl) return;
    const state = this.serverState === "failed" ? "not running" : !this.connected ? "waiting" : `connected${this.clients > 1 ? ` (${this.clients})` : ""}`;
    this.statusEl.setText(`Owlbear: ${state}`);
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
