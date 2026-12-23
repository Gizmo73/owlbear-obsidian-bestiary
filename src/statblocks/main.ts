import {
    addIcon,
    type Command,
    Component,
    MarkdownPostProcessorContext,
    Notice,
    ObsidianProtocolHandler,
    parseYaml,
    type Plugin,
    WorkspaceLeaf
} from "obsidian";
import domtoimage from "dom-to-image";

import StatBlockRenderer from "./view/statblock";
import { nanoid } from "./util/util";
import type { Monster, StatblockParameters } from "../index";
import fastCopy from "fast-copy";

import type { HomebrewCreature } from "obsidian-overload";
import type {
    DefaultLayout,
    Layout,
    StatblockItem
} from "./layouts/layout.types";
import { Layout5e } from "./layouts/basic 5e/basic5e";
import { StatblockSuggester } from "./suggest";
import { DefaultLayouts } from "./layouts";
import { isUnfinished } from "../shared/creature";
import { escapeLineBreaks } from "../shared/linebreaks";
import { findProblem } from "../shared/problems";
import { showProblem } from "./view/problem";
import type { StatblockData } from "index";
import LayoutManager from "./layouts/manager";
import { CREATURE_VIEW, CreatureView } from "./combatant";
import { API } from "./api/api";
import { Linkifier } from "./parser/linkify";
import { Bestiary } from "./bestiary/bestiary";
import type { LayoutBackups } from "../plugin/layout-backups";

/** The Dice Roller plugin's EXPECTED_AVERAGE. */
export const EXPECTED_AVERAGE = "Average";

/** The Fantasy Statblocks release this code comes from; reported by the API. */
const UPSTREAM_VERSION = { major: 4, minor: 10, patch: 3 };

/** What the statblock code needs from the plugin it is part of. */
export interface StatblockHost extends Plugin {
    loadStatblockData(): StatblockData | null;
    /** Stores the settings, backing up layouts that changed. */
    saveStatblockData(data: StatblockData): Promise<void>;
    layoutBackups: LayoutBackups;
}

export const DICE_ROLLER_SOURCE = "FANTASY_STATBLOCKS_PLUGIN";

const DEFAULT_DATA: StatblockData = {
    monsters: [],
    defaultLayouts: {},
    builtInLayouts: [],
    fieldDefaults: {},
    layouts: [],
    default: Layout5e.name,
    useDice: true,
    renderDice: false,
    export: true,
    showAdvanced: false,
    version: {
        major: null,
        minor: null,
        patch: null
    },
    paths: ["/"],
    autoParse: false,
    tryToRenderLinks: true,
    debug: false,
    notifiedOfFantasy: false,
    hideConditionHelp: false,
    alwaysImport: false,
    defaultLayoutsIntegrated: false,
    atomicWrite: false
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

    getRoller(str: string) {
        if (!this.canUseDiceRoller) return;
        const roller = window.DiceRoller.getRollerSync(str, DICE_ROLLER_SOURCE);
        return roller;
    }
    getRollerString(str: string) {
        if (!this.canUseDiceRoller) return str;
        return window.DiceRoller.getRollerString(str, DICE_ROLLER_SOURCE);
    }
    get diceRollerInstalled() {
        if (window.DiceRoller != null) {
            return true;
        }
        return false;
    }
    get canUseDiceRoller() {
        if (this.diceRollerInstalled) {
            return this.settings.useDice;
        }
        return false;
    }

    get creature_view() {
        const leaves = this.app.workspace.getLeavesOfType(CREATURE_VIEW);
        const leaf = leaves?.length ? leaves[0] : null;
        if (leaf && leaf.view && leaf.view instanceof CreatureView)
            return leaf.view;
    }
    /** The Creature pane, if one is open. A pane in a background tab isn't loaded until it's needed. */
    async findCreatureView(): Promise<CreatureView | undefined> {
        const [leaf] = this.app.workspace.getLeavesOfType(CREATURE_VIEW);
        await (
            leaf as WorkspaceLeaf & { loadIfDeferred?: () => Promise<void> }
        )?.loadIfDeferred?.();
        return this.creature_view;
    }
    async openCreatureView(newPane: boolean = false) {
        let leaf: WorkspaceLeaf;
        const existing = this.app.workspace.getLeavesOfType(CREATURE_VIEW);

        if (!newPane && existing?.length) {
            leaf = existing.shift();
        } else {
            if (newPane && existing?.length) {
                leaf = this.app.workspace.createLeafInParent(
                    existing[0].parent,
                    existing[0].parent.children.length
                );
            } else {
                leaf = this.app.workspace.getRightLeaf(true);
            }
            await leaf.setViewState({
                type: CREATURE_VIEW
            });
        }
        await this.app.workspace.revealLeaf(leaf);
        await (
            leaf as WorkspaceLeaf & { loadIfDeferred?: () => Promise<void> }
        ).loadIfDeferred?.();
        return leaf.view as CreatureView;
    }

    #creaturePaneProtocolHandler: ObsidianProtocolHandler = (data) => {
        const name = data?.creature ?? data?.name ?? "";

        if (Bestiary.hasCreature(name)) {
            const creature = Bestiary.get(name);
            if (!this.creature_view) {
                this.openCreatureView().then((v) => v.render(creature));
            } else {
                this.creature_view.render(creature);
            }
        }
    };
    /** Called by the host once this component is loaded. */
    async start() {
        this.app.workspace.trigger("fantasy-statblocks:loaded", null);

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

        this.addCommand({
            id: "open-creature-view",
            name: "Open Creature pane",
            checkCallback: (checking) => {
                const existing =
                    this.app.workspace.getLeavesOfType(CREATURE_VIEW);
                if (!existing.length) {
                    if (!checking) {
                        this.openCreatureView();
                    }
                    return true;
                }
                return false;
            }
        });
        this.addCommand({
            id: "reveal-creature-view",
            name: "Reveal Creature pane",
            checkCallback: (checking) => {
                const existing =
                    this.app.workspace.getLeavesOfType(CREATURE_VIEW);
                if (existing.length) {
                    if (!checking) {
                        this.openCreatureView();
                    }
                    return true;
                }
                return false;
            }
        });
        this.addCommand({
            id: "open-new-creature-view",
            name: "Open new Creature pane",
            callback: () => {
                this.openCreatureView(true);
            }
        });
        this.host.addRibbonIcon("skull", "Open Creature pane", async (evt) => {
            this.openCreatureView(evt.getModifierState("Meta"));
        });

        this.host.registerObsidianProtocolHandler(
            "creature-pane",
            this.#creaturePaneProtocolHandler.bind(this)
        );

        addIcon(
            "markdown-icon",
            `<svg fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512"><!--! Font Awesome Pro 6.2.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license (Commercial License) Copyright 2022 Fonticons, Inc. --><path d="M593.8 59.1H46.2C20.7 59.1 0 79.8 0 105.2v301.5c0 25.5 20.7 46.2 46.2 46.2h547.7c25.5 0 46.2-20.7 46.1-46.1V105.2c0-25.4-20.7-46.1-46.2-46.1zM338.5 360.6H277v-120l-61.5 76.9-61.5-76.9v120H92.3V151.4h61.5l61.5 76.9 61.5-76.9h61.5v209.2zm135.3 3.1L381.5 256H443V151.4h61.5V256H566z"/></svg>`
        );

        (window["FantasyStatblocks"] = this.api) &&
            this.register(() => delete window["FantasyStatblocks"]);

        this.host.registerMarkdownCodeBlockProcessor(
            "statblock",
            this.postprocessor.bind(this)
        );

        this.host.registerEditorSuggest(new StatblockSuggester(this));

        this.host.registerView(
            CREATURE_VIEW,
            (leaf: WorkspaceLeaf) => new CreatureView(leaf, this)
        );
        if (this.canUseDiceRoller) {
            window.DiceRoller.registerSource(DICE_ROLLER_SOURCE, {
                showDice: true,
                shouldRender: this.settings.renderDice,
                showFormula: false,
                showParens: false,
                expectedValue: EXPECTED_AVERAGE,
                text: null
            });
        }
        this.registerEvent(
            this.app.workspace.on("dice-roller:loaded", () => {
                window.DiceRoller.registerSource(DICE_ROLLER_SOURCE, {
                    showDice: true,
                    shouldRender: this.settings.renderDice,
                    showFormula: false,
                    showParens: false,
                    expectedValue: EXPECTED_AVERAGE,
                    text: null
                });
            })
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
        if (!this.settings.defaultLayoutsIntegrated) {
            for (const layout of this.settings.layouts) {
                layout.id = nanoid();
            }
            this.settings.default = (
                this.layouts.find(
                    ({ name }) => name == this.settings.default
                ) ?? Layout5e
            ).id;

            this.settings.defaultLayoutsIntegrated = true;
        }
        if (Array.isArray(this.settings.defaultLayouts)) {
            const map: Record<string, DefaultLayout> = {};
            for (const layout of this.settings
                .defaultLayouts as DefaultLayout[]) {
                if (layout.removed || layout.edited) {
                    map[layout.id] = layout;
                }
            }
            this.settings.defaultLayouts = map;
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
        if (Bestiary.isLocal(monster.name)) {
            //already exists, replace it
            const index = this.settings.monsters.findIndex(
                ([name]) => name === monster.name
            );
            if (index >= 0) {
                this.settings.monsters.splice(index, 1, [
                    monster.name,
                    monster
                ]);
            } else {
                this.settings.monsters.push([monster.name, monster]);
            }
        } else {
            this.settings.monsters.push([monster.name, monster]);
        }
        Bestiary.addLocalCreature(monster);

        if (save) {
            await this.saveSettings();
        }
    }
    async saveMonsters(monsters: Monster[]) {
        for (let monster of monsters) {
            await this.saveMonster(monster, false);
        }
        await this.saveSettings();
    }

    async updateMonster(oldMonster: Monster, newMonster: Monster) {
        await this.deleteMonsters(oldMonster.name);
        await this.saveMonster(newMonster);
    }

    async deleteMonsters(...monsters: string[]) {
        for (let monster of monsters) {
            Bestiary.removeLocalCreature(monster);
        }
        this.settings.monsters = this.settings.monsters.filter(
            ([name]) => !monsters.includes(name)
        );
        await this.saveSettings();
    }

    exportAsPng(name: string, containerEl: Element) {
        function filter(node: HTMLElement) {
            return !node.hasClass || !node.hasClass("clickable-icon");
        }
        const content =
            containerEl.querySelector<HTMLDivElement>(".statblock-content");
        if (content) delete content.style["boxShadow"];
        domtoimage
            .toPng(containerEl, {
                filter: filter,
                style: { height: "100%" }
            })
            .then((url) => {
                const link = document.createElement("a");
                link.download = name + ".png";
                link.href = url;
                link.click();
                link.detach();
            })
            .catch((e) => {
                new Notice(
                    `There was an error creating the image: \n\n${e.message}`
                );
                console.error(e);
            });
    }

    get layouts() {
        return this.manager.getAllLayouts();
    }

    get defaultLayout() {
        return this.manager.getDefaultLayout();
    }

    getLayoutOrDefault(monster: Monster): Layout {
        return this.manager.getLayoutOrDefault(monster.layout);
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
            /** Replace Links */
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
    //backwards-compat
    render(creature: HomebrewCreature, el: HTMLElement, display?: string) {
        this.api.render(creature, el, display);
    }
}
