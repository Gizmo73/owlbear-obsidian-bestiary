<script lang="ts">
    import Traits from "./Traits.svelte";
    import Heading from "./Heading.svelte";
    import PropertyLine from "./PropertyLine.svelte";
    import Rule from "./Rule.svelte";
    import Saves from "./Saves.svelte";
    import SectionHeading from "./SectionHeading.svelte";
    import Subheading from "./Subheading.svelte";
    import Table from "./Table.svelte";
    import Abilities from "./Abilities.svelte";
    import { isBlank } from "../../../shared/creature";
    import Text from "./Text.svelte";
    import { getAllContexts, getContext } from "svelte";
    import Image from "./Image.svelte";
    import type { Layout, StatblockItem } from "src/layouts/layout.types";
    import { slugify, stringify } from "src/util/util";
    import Collapse from "./Collapse.svelte";
    import JavaScript from "./JavaScript.svelte";
    import Content from "./Content.svelte";
    import SpellItem from "./SpellItem.svelte";
    import type StatBlockPlugin from "src/main";
    import type { Monster, Trait } from "index";
    import { Linkifier } from "src/parser/linkify";
    import Action from "./Action.svelte";
    import type { Writable } from "svelte/store";
    import type { EditingOptions } from "src/editing";
    import { shownCondition } from "../script";

    export let statblock: StatblockItem[];
    export let ready: boolean;
    export let classes: string[];
    export let layout: Layout;
    export let columns: number;
    export let plugin: StatBlockPlugin;

    const monsterStore = getContext<Writable<Monster>>("monster");
    let monster = $monsterStore;
    monsterStore.subscribe((m) => (monster = m));
    const ensureColon = (header: string) => {
        if (/[^a-zA-Z0-9]$/.test(header)) return header;
        return `${header}:`;
    };
    const targets: HTMLElement[] = [];

    /** These draw one field, and are all made the same way. */
    const FIELDS: Partial<Record<StatblockItem["type"], any>> = {
        abilities: Abilities,
        heading: Heading,
        image: Image,
        property: PropertyLine,
        saves: Saves,
        subheading: Subheading,
        table: Table,
        text: Text
    };
    type Spell = { level?: string; spells: string };
    type SpellBlock = { header: string; spells: Array<Spell> };

    const checkConditioned = (item: StatblockItem): boolean => {
        if (item.conditioned == null || !item.conditioned) return true;
        if ("nested" in item) {
            return item.nested.some((prop) => checkConditioned(prop));
        }
        if (
            item.type == "ifelse" ||
            item.type == "javascript" ||
            item.type == "layout"
        )
            return true;

        if (!("properties" in item)) return true;
        if (!item.properties.length) return true;
        return item.properties.some((prop) => {
            const value = monster[prop];
            return (
                typeof value === "number" ||
                (typeof value === "string" && value.length > 0) ||
                (Array.isArray(value) && !isBlank(value))
            );
        });
    };

    const context = getAllContexts();
    type ContainerAndClasses = { container?: HTMLElement; classes?: string[] };
    const createDivForStatblockItem = (
        item: StatblockItem,
        params: ContainerAndClasses = {}
    ) => {
        const cls = `statblock-item-container ${slugify(item.type)}-container ${(
            params.classes ?? []
        ).join(" ")}`;
        return params.container ? params.container.createDiv(cls) : createDiv(cls);
    };
    const addSectionHeading = (item: StatblockItem, target: HTMLElement) =>
        new SectionHeading({ target, props: { monster, item }, context });

    /** Text ending in a colon, or without one, is a header; a level with spells goes under it. */
    const readSpells = (list: unknown[]): SpellBlock[] => {
        const blocks: SpellBlock[] = [];
        const link = (spells: string) =>
            Linkifier.linkifySpells(spells, context.get("context") as string);
        for (const entry of list) {
            if (
                typeof entry === "string" &&
                (entry.endsWith(":") || !entry.includes(":"))
            ) {
                blocks.push({ header: ensureColon(entry), spells: [] });
                continue;
            }
            // A spell level without spells isn't shown.
            if (isBlank(entry)) continue;
            if (!blocks.length) {
                blocks.push({
                    header: `${monster.name} knows the following spells:`,
                    spells: []
                });
            }
            const [level, spells] =
                typeof entry === "object"
                    ? Object.entries(entry)[0]
                    : [undefined, entry];
            blocks.at(-1).spells.push({ level, spells: link(stringify(spells)) });
        }
        return blocks;
    };

    /**
     * In the layout editor every block is one element with its ID, holding all it draws, so it can be
     * picked and moved as one. (Otherwise the parts are separate, to be divided over the columns.)
     */
    const editing: EditingOptions | undefined = (
        getContext<any>("renderer") as { rendererParameters?: any }
    )?.rendererParameters?.editing;
    /** Inside another layout: those blocks aren't this layout's to edit. */
    let foreign = false;
    const getElementForStatblockItem = (
        item: StatblockItem,
        params: ContainerAndClasses = {}
    ): HTMLElement[] => {
        if (!editing || foreign) return drawStatblockItem(item, params);
        const el = createDiv("statblock-edit-block");
        el.dataset.block = item.id;
        params.container?.append(el);
        if (item.type === "ifelse") {
            // Every branch, whatever the creature: otherwise it couldn't be edited.
            const shown = shownCondition(
                item,
                editing.creature as unknown as Monster,
                plugin,
                (e) => editing.failed(item, e)
            );
            for (const [i, { condition, nested }] of (
                item.conditions ?? []
            ).entries()) {
                const branch = el.createDiv("statblock-edit-branch");
                const rule = (condition ?? "")
                    .trim()
                    .replace(/^return\s+/, "")
                    .replace(/\s+/g, " ");
                branch.createDiv({
                    cls: "statblock-edit-tag",
                    text: `${i === shown ? "✓ " : ""}${rule ? `Only if: ${rule}` : "Otherwise"}`
                });
                for (const block of nested ?? [])
                    getElementForStatblockItem(block, { container: branch });
            }
        } else {
            foreign = item.type === "layout";
            const parts = drawStatblockItem(item, { classes: params.classes });
            foreign = false;
            el.append(
                ...parts.filter(
                    (part) =>
                        !parts.some((p) => p !== part && p.contains(part))
                )
            );
        }
        const drawn = el.querySelector(
            "*:not(.statblock-item-container):not(.statblock-inline-item):not(.flex-container:empty):not(.statblock-javascript:empty)"
        );
        if (!drawn) {
            el.empty();
            el.addClass("is-empty");
            el.createDiv({
                cls: "statblock-edit-empty",
                text: editing.describe(item)
            });
        }
        if (editing.isSample(item)) el.addClass("is-sample");
        return [el];
    };

    const drawStatblockItem = (
        item: StatblockItem,
        params: ContainerAndClasses = {}
    ): HTMLElement[] => {
        if (!checkConditioned(item)) {
            return [];
        }
        const { container, classes } = params;
        const targets: HTMLElement[] = [];
        const target = createDivForStatblockItem(item, { container, classes });
        context.set("item", item);
        targets.push(target);
        const Field = FIELDS[item.type];
        if (Field) new Field({ target, props: { monster, item }, context });
        switch (item.type) {
            case "group": {
                if (item.heading) addSectionHeading(item, target);
                for (const nested of item.nested ?? []) {
                    const element = getElementForStatblockItem(nested, {
                        container: target,
                        classes: item.cls
                            ? [...(classes ?? []), item.cls]
                            : (classes ?? [])
                    });

                    targets.push(...element);
                }
                break;
            }
            case "action": {
                new Action({
                    target,
                    props: {
                        block: item,
                        monster
                    }
                });
                break;
            }
            case "javascript": {
                new JavaScript({
                    target,
                    props: {
                        block: item
                    }
                });
                break;
            }
            case "collapse": {
                const elements = [];
                for (const nested of item.nested) {
                    const element = getElementForStatblockItem(nested);
                    elements.push(...element);
                }
                new Collapse({
                    target,
                    props: {
                        block: item,
                        elements
                    }
                });

                break;
            }
            case "ifelse": {
                const shown = shownCondition(item, monster, plugin, (e) =>
                    console.error(e)
                );
                for (const block of item.conditions?.[shown]?.nested ?? []) {
                    const element = getElementForStatblockItem(block, {
                        container: target
                    });
                    targets.push(...element);
                }
                break;
            }
            case "inline": {
                if (item.heading) addSectionHeading(item, target);
                const inline = createDivForStatblockItem(item, {
                    container: target,
                    classes: [
                        "statblock-item-inline",
                        ...(item.cls
                            ? [...(classes ?? []), item.cls]
                            : (classes ?? []))
                    ]
                });
                for (const nested of item.nested ?? []) {
                    getElementForStatblockItem(nested, {
                        container: inline.createDiv(
                            `statblock-inline-item ${slugify(
                                nested.type
                            )}-container`
                        )
                    });
                }
                targets.push(inline);
                break;
            }
            case "layout": {
                const layout = plugin.manager.getLayout(item.layout);
                if (layout?.blocks?.length) {
                    targets.push(
                        ...getElementForStatblockItem(
                            {
                                type: "group",
                                nested: layout.blocks,
                                id: item.layout,
                                properties: []
                            },
                            {
                                classes: [
                                    ...(classes ?? []),
                                    `${slugify(layout.name)}-nested`
                                ]
                            }
                        )
                    );
                }
                break;
            }
            case "spells": {
                const field = item.properties[0];
                if (!Array.isArray(monster[field])) return [];
                const draw = (Part: any, props: object) => {
                    const holder = createDiv();
                    new Part({ target: holder, props });
                    targets.push(holder.firstElementChild as HTMLElement);
                };
                for (const [i, block] of readSpells(monster[field]).entries()) {
                    draw(Traits, {
                        name: i === 0 ? (item.heading ?? "Spellcasting") : "",
                        property: field,
                        desc: block.header,
                        item,
                        monster,
                        trait: monster[field]
                    });
                    for (const [i, spell] of block.spells.entries()) {
                        draw(SpellItem, {
                            spell,
                            first: i === 0,
                            last: i === block.spells.length - 1
                        });
                    }
                }
                break;
            }
            case "traits": {
                const field = item.properties[0];
                if (!Array.isArray(monster[field])) return [];
                // Without the ones still to be filled in.
                const [first, ...rest] = (monster[field] as Trait[]).filter(
                    (t) => !isBlank(t)
                );
                if (!first) return [];

                const draw = (
                    trait: Trait,
                    property: string,
                    parent: HTMLElement | Window
                ) => {
                    const target = parent.createDiv(
                        "statblock-item-container statblock-trait-prop"
                    );
                    new Traits({
                        target,
                        props: {
                            name: trait.name,
                            desc: trait.desc,
                            property,
                            item,
                            monster,
                            trait
                        },
                        context
                    });
                    return target;
                };
                const firstElement = createDivForStatblockItem(item, {
                    container: target
                });
                targets.push(firstElement);
                if (item.heading) {
                    addSectionHeading(
                        item,
                        firstElement.createDiv("statblock-section-heading")
                    );
                }
                if (item.subheadingText?.length) {
                    const desc = item.subheadingText.replace(
                        /\{\{monster\}\}/g,
                        monster.name
                    );
                    targets.push(
                        draw({ name: "", desc }, "trait-subheading", firstElement)
                    );
                }
                draw(first, field, firstElement);
                for (const trait of rest)
                    targets.push(draw(trait, field, container ?? window));
                break;
            }
        }
        if ("hasRule" in item && item.hasRule) {
            const rule = createDiv(
                [
                    "statblock-item-container rule-container",
                    ...(classes ?? [])
                ].join(" ")
            );
            new Rule({
                target: rule
            });
            targets.push(rule);
        }
        return targets.filter((el) => el.hasChildNodes());
    };
    $: maxHeight =
        !isNaN(Number(monster.columnHeight)) && monster.columnHeight! > 0
            ? monster.columnHeight
            : Infinity;

    if (!targets.length) {
        for (let item of statblock) {
            const elements = getElementForStatblockItem(item);
            if (elements?.length) targets.push(...elements);
        }
    }

    let columnWidth = "400px";

    if (monster.columnWidth) {
        if (typeof monster.columnWidth == "number") {
            columnWidth = `${monster.columnWidth}px`;
        }
        if (typeof monster.columnWidth == "string") {
            columnWidth = monster.columnWidth;
        }
    } else if (layout.columnWidth) {
        columnWidth = `${layout.columnWidth}px`;
    }

    let HEIGHT_READY = false;
    const heights: number[] = [];
    let split: number;
    const buildStatblock = () => {
        const temp = document.body.createDiv({
            cls: "statblock-detached markdown-preview-view",
            attr: {
                style: `width: ${columnWidth}`
            }
        });
        const contentContainer = new Content({
            target: temp.createDiv({
                cls: ["obsidian-statblock-plugin", "statblock", ...classes]
            }),
            props: {
                heights,
                targets,
                columns: 1,
                columnWidth,
                classes
            }
        });
        contentContainer.$on("built", () => {
            const columnEl = temp.querySelector(".column")!;
            for (let target of targets) {
                heights.push(target.scrollHeight);
            }

            if (monster.forceColumns) {
                split = columnEl.scrollHeight / columns;
            } else if (monster.columns && monster.columns > 0) {
                split = Math.max(
                    columnEl.scrollHeight / monster.columns,
                    columnEl.scrollHeight / columns
                );
            } else {
                split = Math.max(
                    600,
                    Math.min(columnEl.scrollHeight / columns, maxHeight!)
                );
            }

            temp.empty();
            temp.detach();

            HEIGHT_READY = true;
        });
    };

    $: {
        if (ready) {
            buildStatblock();
        }
    }
</script>

{#if HEIGHT_READY}
    <Content {heights} {targets} {columns} {columnWidth} {split} {classes} />
{/if}
