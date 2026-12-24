import {
    MarkdownRenderChild,
    TFile,
    getFrontMatterInfo,
    parseYaml,
    stringifyYaml
} from "obsidian";
import fastCopy from "fast-copy";
import type { Monster, StatblockParameters, Trait } from "index";
import type StatBlockPlugin from "src/main";
import type {
    ItemWithProperties,
    Layout,
    StatblockItem
} from "src/layouts/layout.types";
import type { EditingOptions } from "src/editing";
import { Bestiary } from "src/bestiary/bestiary";
import { confirm } from "src/modal/confirm";
import { Linkifier } from "src/parser/linkify";
import { append } from "src/util/util";
import { showProblem } from "./problem";
import Statblock from "./Statblock.svelte";

type RendererParameters = {
    container: HTMLElement;
    plugin: StatBlockPlugin;
    context?: string;
    layout?: Layout;
    /** Drawn in the layout editor. */
    editing?: EditingOptions;
} & CreatureParameters;
type CreatureParameters =
    | { monster: Monster }
    | { params: Partial<StatblockParameters> };

export default class StatBlockRenderer extends MarkdownRenderChild {
    monster!: Monster;
    plugin: StatBlockPlugin;
    params!: Partial<StatblockParameters>;
    context: string;
    layout!: Layout;
    constructor(
        public rendererParameters: RendererParameters,
        public icons = true
    ) {
        super(rendererParameters.container);

        this.plugin = rendererParameters.plugin;
        this.context = rendererParameters.context ?? "";

        this.setCreature(rendererParameters);

        this.setLayout();

        this.init().catch((e) => {
            console.error(e);
            this.containerEl.empty();
            showProblem(this.containerEl, {
                line: null,
                text: "",
                message: `This creature couldn't be drawn: ${(e as Error).message}`
            });
        });
    }
    onload() {
        if (this.rendererParameters.editing) return;
        // Draw again when this layout is saved.
        this.registerEvent(
            this.plugin.app.workspace.on(
                "fantasy-statblocks:layout-changed",
                (id: string) => {
                    if (this.layout?.id !== id) return;
                    this.layout =
                        this.plugin.manager.getLayout(id) ?? this.layout;
                    this.$ui?.$destroy();
                    this.containerEl.empty();
                    this.draw();
                }
            )
        );
    }
    setLayout() {
        this.layout =
            this.rendererParameters.layout ??
            this.plugin.manager.findLayout(
                this.params.layout ?? this.monster.layout,
                this.params.statblock ?? this.monster.statblock
            ) ??
            this.plugin.manager.getDefaultLayout();
    }
    get canSave() {
        return "name" in this.params;
    }

    async build(): Promise<Monster> {
        let built: Partial<Monster> = { ...this.monster, ...this.params };

        if (!Object.values(built).length) built.note = this.context;
        if (built.note) {
            const note = Array.isArray(built.note)
                ? (<string[]>built.note).flat(Infinity).pop()
                : built.note;
            const file = this.plugin.app.metadataCache.getFirstLinkpathDest(
                `${note}`,
                this.context
            );
            if (file instanceof TFile) {
                const info = getFrontMatterInfo(
                    await this.plugin.app.vault.cachedRead(file)
                );
                if (info.exists) {
                    Object.assign(
                        built,
                        fastCopy(
                            parseYaml(
                                Linkifier.transformSource(info.frontmatter)
                            ) ?? {}
                        ),
                        this.params
                    );
                }
            }
        }
        const extensions = Bestiary.getExtensions(built).reverse();
        built = Object.assign(
            built,
            ...extensions,
            this.monster,
            this.params
        );

        for (const block of this.unwrapBlocks(this.layout.blocks)) {
            for (const property of block.properties) {
                const added = `${property}+`;
                if (
                    !(property in built) &&
                    !(added in built) &&
                    !(`${property}-` in built)
                ) {
                    continue;
                }
                switch (block.type) {
                    case "traits":
                        built[property] = combineTraits(property, extensions);
                        break;
                    case "saves":
                        built[property] = [
                            ...asList(built[property]),
                            ...asList(built[added])
                        ];
                        break;
                    default:
                        built[property] =
                            append(built[property], built[added]) ??
                            built[property];
                }
                // Not again for another block, nor once this creature is saved.
                delete built[added];
            }
        }

        built = this.transformLinks(built);

        // An unquoted [[link]] is a list to YAML.
        if (Array.isArray(built.image)) {
            built.image = built.image.flat(2).join("");
        }

        return built as Monster;
    }

    /** The blocks that show a field, out of the groups they are in. */
    unwrapBlocks(
        blocks: StatblockItem[]
    ): (ItemWithProperties & { type: string })[] {
        return blocks.flatMap((block) => {
            if ("nested" in block) return this.unwrapBlocks(block.nested ?? []);
            return "properties" in block ? [block] : [];
        });
    }

    setCreature(creature: CreatureParameters) {
        if ("params" in creature) {
            this.params = creature.params;
            this.monster = {
                ...(Bestiary.get(this.params.monster) ??
                    Bestiary.get(this.params.creature))
            } as Monster;
        } else {
            this.params = {};
            this.monster = creature.monster;
        }
    }

    $ui!: Statblock;
    async init() {
        this.containerEl.empty();
        this.monster = await this.build();
        this.draw();
        this.watchExtensions();
    }
    draw() {
        this.$ui = new Statblock({
            target: this.containerEl,
            props: {
                context: this.context,
                monster: this.monster,
                statblock: this.layout.blocks,
                layout: this.layout,
                plugin: this.plugin,
                renderer: this,
                canSave: this.canSave,
                icons: this.icons
            }
        });
        this.$ui.$on("save", async () => {
            if (
                Bestiary.hasCreature(this.monster.name) &&
                !(await confirm(
                    this.plugin.app,
                    "This will overwrite the creature by this name saved in settings. Are you sure?"
                ))
            )
                return;
            this.plugin.saveMonster({
                ...fastCopy(this.monster),
                source: this.monster.source ?? "Homebrew",
                layout: this.layout.name
            } as Monster);
        });

        this.$ui.$on("export", () => {
            this.plugin.exportAsPng(
                this.monster.name,
                this.containerEl.firstElementChild!
            );
        });
    }
    /** Follow changes to this creature in the bestiary, and to what it extends. */
    watchExtensions() {
        this.registerEvent(
            this.plugin.app.workspace.on(
                "fantasy-statblocks:bestiary:creature-added",
                async ({ name }) => {
                    if (!Bestiary.getExtensionNames(this.monster).includes(name))
                        return;
                    // From how it was written, or its inherited values would count as its own.
                    this.setCreature(this.rendererParameters);
                    if ("monster" in this.rendererParameters)
                        this.monster = fastCopy(
                            Bestiary.get(this.monster.name) ?? this.monster
                        ) as Monster;
                    this.monster = await this.build();
                    this.$ui.$set({ monster: this.monster });
                }
            )
        );
    }
    transformLinks(monster: Partial<Monster>): Partial<Monster> {
        return parseYaml(
            Linkifier.transformSource(
                stringifyYaml(monster).replace(/\\#/g, "#")
            )
        );
    }
}

/** Saves can be a list, or one object of them. */
function asList(saves: unknown): unknown[] {
    if (Array.isArray(saves)) return saves;
    if (!saves || typeof saves !== "object") return [];
    return Object.entries(saves).map(([key, value]) => ({ [key]: value }));
}

/**
 * The traits of a creature and of what it extends (furthest first). By name, each can set a trait,
 * take one out (`actions-`) or change one that's there (`actions~`). `actions+` are always shown.
 */
function combineTraits(
    property: string,
    creatures: Partial<Monster>[]
): Trait[] {
    const traits: Map<string, Trait> = new Map();
    const added: Trait[] = [];
    for (const creature of creatures) {
        const list = (suffix = "") => asTraits(creature[property + suffix]);
        for (const trait of list()) traits.set(trait.name, trait);
        for (const { name } of list("-")) traits.delete(name);
        for (const trait of list("~"))
            if (traits.has(trait.name)) traits.set(trait.name, trait);
        added.push(...list("+"));
    }
    return [...traits.values(), ...added];
}

/** Traits are objects, or lists of a name and text. */
function asTraits(traits: unknown): Trait[] {
    if (!Array.isArray(traits)) return [];
    return traits.flatMap((trait) => {
        if (Array.isArray(trait))
            return trait.length
                ? [{ name: trait[0], desc: trait.slice(1).join("") }]
                : [];
        return trait && typeof trait == "object" && "name" in trait
            ? [trait]
            : [];
    });
}
