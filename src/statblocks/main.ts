import {
    type Command,
    Component,
    type MarkdownPostProcessorContext,
    Notice,
    parseYaml,
    type Plugin,
    WorkspaceLeaf
} from "obsidian";
import domtoimage from "dom-to-image";

import StatBlockRenderer from "./view/statblock";
import type { Monster, StatblockData, StatblockParameters } from "index";
import fastCopy from "fast-copy";

import type { StatblockItem } from "./layouts/layout.types";
import { Layout5e } from "./layouts/basic 5e/basic5e";
import { StatblockSuggester } from "./suggest";
import { DefaultLayouts } from "./layouts";
import { isUnfinished } from "../shared/creature";
import { escapeLineBreaks } from "../shared/linebreaks";
import { findProblem } from "../shared/problems";
import { showProblem } from "./view/problem";
import LayoutManager from "./layouts/manager";
import { CREATURE_VIEW, CreatureView } from "./combatant";
import { API } from "./api/api";
import { Linkifier } from "./parser/linkify";
import { Bestiary } from "./bestiary/bestiary";
import type { LayoutBackups } from "../plugin/layout-backups";

/** The Fantasy Statblocks release this code comes from; reported by the API. */
const UPSTREAM_VERSION = { major: 4, minor: 10, patch: 3 };

/** What the statblock code needs from the plugin it is part of. */
export interface StatblockHost extends Plugin {
    loadStatblockData(): StatblockData | null;
    /** Stores the settings, backing up layouts that changed. */
    saveStatblockData(data: StatblockData): Promise<void>;
    layoutBackups: LayoutBackups;
    editLayout(id: string): void;
}

const DICE_ROLLER_SOURCE = "FANTASY_STATBLOCKS_PLUGIN";

const DEFAULT_DATA: StatblockData = {
    monsters: [],
    defaultLayouts: {},
    builtInLayouts: [],
    fieldDefaults: {},
    layouts: [],
    default: Layout5e.name,
    useDice: true,
    renderDice: false,
    version: UPSTREAM_VERSION,
    paths: ["/"],
    autoParse: false,
    tryToRenderLinks: true,
    debug: false,
    alwaysImport: false
};

/**
 * Fantasy Statblocks, as a part of the bridge plugin rather than a plugin of its own.
 * Commands, views and code blocks are registered on the host, which also stores the settings.
 */
export default class StatBlockPlugin extends Component {
    settings: StatblockData;
    manager = new LayoutManager();
    api: API = new API(this);

    constructor(public host: StatblockHost) {
        super();
    }
    get app() {
        return this.host.app;
    }
    get manifest() {
        return this.host.manifest;
    }
    addCommand(command: Command) {
        return this.host.addCommand(command);
    }

    getRollerString(str: string) {
        if (!this.canUseDiceRoller) return str;
        return window.DiceRoller.getRollerString(str, DICE_ROLLER_SOURCE);
    }
    get diceRollerInstalled() {
        return window.DiceRoller != null;
    }
    get canUseDiceRoller() {
        return this.diceRollerInstalled && this.settings.useDice;
    }
    /** Tell Dice Roller how dice in statblocks look. */
    setUpDiceRoller() {
        if (!this.diceRollerInstalled) return;
        window.DiceRoller.registerSource(DICE_ROLLER_SOURCE, {
            showDice: true,
            shouldRender: this.settings.renderDice,
            showFormula: false,
            showParens: false,
            expectedValue: "Average",
            text: null
        });
    }

    get creatureLeaves(): (WorkspaceLeaf & {
        loadIfDeferred?: () => Promise<void>;
    })[] {
        return this.app.workspace.getLeavesOfType(CREATURE_VIEW);
    }
    /** The Creature pane, if one is open. A pane in a background tab isn't loaded until it's needed. */
    async findCreatureView(): Promise<CreatureView | undefined> {
        const [leaf] = this.creatureLeaves;
        await leaf?.loadIfDeferred?.();
        if (leaf?.view instanceof CreatureView) return leaf.view;
    }
    async openCreatureView(newPane: boolean = false) {
        const { workspace } = this.app;
        let [leaf] = this.creatureLeaves;
        if (!leaf || newPane) {
            leaf = leaf
                ? workspace.createLeafInParent(
                      leaf.parent,
                      leaf.parent.children.length
                  )
                : workspace.getRightLeaf(true);
            await leaf.setViewState({ type: CREATURE_VIEW });
        }
        await workspace.revealLeaf(leaf);
        await leaf.loadIfDeferred?.();
        return leaf.view as CreatureView;
    }

    /** Called by the host once this component is loaded. */
    async start() {
        this.app.workspace.trigger("fantasy-statblocks:loaded");

        await this.loadSettings();
        await this.saveSettings();

        this.manager.initialize(this.settings);
        this.register(() => this.manager.unload());

        Bestiary.initialize(this);
        Linkifier.initialize(this.app.metadataCache, this.app);

        this.register(() => Linkifier.unload());

        this.host.registerHoverLinkSource(this.manifest.id, {
            display: this.manifest.name,
            defaultMod: false
        });

        // Two commands for one thing, so either can keep its hotkey.
        for (const [id, name, open] of [
            ["open-creature-view", "Open Creature pane", false],
            ["reveal-creature-view", "Reveal Creature pane", true]
        ] as const) {
            this.addCommand({
                id,
                name,
                checkCallback: (checking) => {
                    if (this.creatureLeaves.length > 0 !== open) return false;
                    if (!checking) this.openCreatureView();
                    return true;
                }
            });
        }
        this.addCommand({
            id: "open-new-creature-view",
            name: "Open new Creature pane",
            callback: () => {
                this.openCreatureView(true);
            }
        });
        this.host.addRibbonIcon("skull", "Open Creature pane", (evt) => {
            this.openCreatureView(evt.getModifierState("Meta"));
        });

        // obsidian://creature-pane?name=Goblin
        this.host.registerObsidianProtocolHandler(
            "creature-pane",
            async ({ creature, name }) => {
                const monster = Bestiary.get(creature ?? name);
                if (monster) (await this.openCreatureView()).render(monster);
            }
        );

        window.FantasyStatblocks = this.api;
        this.register(() => delete window.FantasyStatblocks);

        this.host.registerMarkdownCodeBlockProcessor(
            "statblock",
            this.postprocessor.bind(this)
        );

        this.host.registerEditorSuggest(new StatblockSuggester(this));

        this.host.registerView(
            CREATURE_VIEW,
            (leaf: WorkspaceLeaf) => new CreatureView(leaf, this)
        );
        this.setUpDiceRoller();
        this.registerEvent(
            this.app.workspace.on("dice-roller:loaded", () =>
                this.setUpDiceRoller()
            )
        );
    }

    async loadSettings() {
        const settings = this.host.loadStatblockData();
        this.settings = {
            ...DEFAULT_DATA,
            ...settings
        };
        this.settings.fieldDefaults = { ...this.settings.fieldDefaults };
        this.settings.builtInLayouts = [...(this.settings.builtInLayouts ?? [])];
        // Changes to a built-in layout that isn't included any more: it's the user's own now.
        this.settings.defaultLayouts = { ...this.settings.defaultLayouts };
        this.settings.layouts = [...this.settings.layouts];
        for (const [id, stored] of Object.entries(this.settings.defaultLayouts)) {
            if (DefaultLayouts.some((l) => l.id === id)) continue;
            const { edited, removed, updatable, version, ...layout } = stored;
            if (!edited || removed) continue;
            if (!this.settings.layouts.some((l) => l.id === id))
                this.settings.layouts.push(layout);
            delete this.settings.defaultLayouts[id];
        }
        for (const layout of DefaultLayouts) {
            if (!(layout.id in this.settings.defaultLayouts)) continue;
            if (layout.version == null) continue;
            const existing = this.settings.defaultLayouts[layout.id];
            if (existing.version >= layout.version) continue;
            if (existing.edited) {
                existing.updatable = true;
                continue;
            }
            existing.blocks = fastCopy(layout.blocks);
        }

        // Older layouts have spell blocks without a field.
        function fixSpells(...blocks: StatblockItem[]) {
            for (const block of blocks) {
                if (block.type == "spells") {
                    if (!block.properties.length)
                        block.properties.push("spells");
                }
                if ("nested" in block) {
                    fixSpells(...block.nested);
                }
            }
        }
        for (const layout of this.settings.layouts) {
            fixSpells(...layout.blocks);
        }

        this.settings.version = { ...UPSTREAM_VERSION };
    }
    async saveSettings() {
        this.app.workspace.trigger(
            "fantasy-statblocks:settings-change",
            this.settings
        );
        await this.host.saveStatblockData(this.settings);
    }
    async saveMonster(monster: Monster, save: boolean = true) {
        if (!monster.name) return;
        const { monsters } = this.settings;
        const index = monsters.findIndex(([name]) => name === monster.name);
        monsters.splice(index < 0 ? monsters.length : index, 1, [
            monster.name,
            monster
        ]);
        Bestiary.addLocalCreature(monster);

        if (save) {
            await this.saveSettings();
        }
    }
    async saveMonsters(monsters: Monster[]) {
        for (const monster of monsters) {
            await this.saveMonster(monster, false);
        }
        await this.saveSettings();
    }

    async updateMonster(oldMonster: Monster, newMonster: Monster) {
        if (oldMonster.name) await this.deleteMonsters(oldMonster.name);
        await this.saveMonster(newMonster);
    }

    async deleteMonsters(...monsters: string[]) {
        for (const monster of monsters) {
            Bestiary.removeLocalCreature(monster);
        }
        this.settings.monsters = this.settings.monsters.filter(
            ([name]) => !monsters.includes(name)
        );
        await this.saveSettings();
    }

    async exportAsPng(name: string, containerEl: Element) {
        containerEl
            .querySelector<HTMLElement>(".statblock-content")
            ?.style.removeProperty("box-shadow");
        try {
            const href = await domtoimage.toPng(containerEl, {
                filter: (node: HTMLElement) =>
                    !node.hasClass?.("clickable-icon"),
                style: { height: "100%" }
            });
            createEl("a", { href, attr: { download: `${name}.png` } }).click();
        } catch (e) {
            new Notice(`There was an error creating the image: \n\n${e.message}`);
            console.error(e);
        }
    }

    async postprocessor(
        source: string,
        el: HTMLElement,
        ctx: MarkdownPostProcessorContext
    ) {
        el.addClass("statblock-plugin-container");
        el.parentElement?.addClass("statblock-plugin-parent");

        let params: StatblockParameters;
        try {
            params = parseYaml(
                Linkifier.transformSource(escapeLineBreaks(source))
            );
            if (
                Array.isArray(params) ||
                typeof (params ?? {}) !== "object"
            )
                throw new Error("not a list of fields");
        } catch (e) {
            showProblem(
                el,
                findProblem(source, (s) => Linkifier.transformSource(s)) ?? {
                    line: null,
                    text: "",
                    message: (e as Error).message
                }
            );
            return;
        }
        if (isUnfinished(params)) {
            el.createDiv({
                cls: "statblock-unfinished",
                text: "New creature, nothing to show yet"
            });
            return;
        }
        ctx.addChild(
            new StatBlockRenderer({
                container: el,
                plugin: this,
                params,
                context: ctx.sourcePath
            })
        );
    }
}
