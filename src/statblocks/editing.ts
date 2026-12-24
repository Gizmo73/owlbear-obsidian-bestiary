// What the layout editor (src/plugin/layout-editor.ts) uses of the statblock code.

import type { Component } from "obsidian";
import type { Monster } from "index";
import type StatBlockPlugin from "src/main";
import type {
    DefaultLayout,
    Layout,
    StatblockItem,
    StatblockItemMap
} from "src/layouts/layout.types";
import { DefaultLayouts } from "src/layouts";
import { Bestiary } from "src/bestiary/bestiary";
import { blockGenerator } from "src/settings/layout/blocks/add";
import { nanoid } from "src/util/util";
import { getDiceParsingDefaults } from "src/parser/dice-parsing";
import StatBlockRenderer from "src/view/statblock";
import { DefaultLayoutCSSProperties } from "src/layouts/layout.css";
import fastCopy from "fast-copy";

export { withScript } from "src/view/script";
/** The dice rules of a layout that has none of its own. */
export { getDiceParsingDefaults as defaultDiceRules };

/** What colours, fonts and sizes are unless a layout sets them. */
export const styleDefaults = DefaultLayoutCSSProperties as Record<
    string,
    string | null
>;

export interface EditingOptions {
    /** As it really is, to decide on conditions; the one drawn may have samples. */
    creature: Record<string, unknown>;
    /** A script of this block didn't run. */
    failed(item: StatblockItem, error: unknown): void;
    /** Shown for a block that draws nothing. */
    describe(item: StatblockItem): string;
    /** Is what it shows made up? */
    isSample(item: StatblockItem): boolean;
}

/** Draw a creature; the caller owns the result (`addChild`). */
export function drawStatblock(
    plugin: StatBlockPlugin,
    container: HTMLElement,
    monster: Record<string, unknown>,
    layout: Layout,
    editing?: EditingOptions
): Component {
    return new StatBlockRenderer(
        {
            container,
            plugin,
            monster: fastCopy(monster) as unknown as Monster,
            layout,
            editing
        },
        false
    );
}

export const newBlock = (type: string): StatblockItem =>
    blockGenerator(type as keyof StatblockItemMap);

export const creatures = (): Record<string, unknown>[] =>
    Bestiary.isResolved()
        ? Bestiary.getBestiaryNames().map(
              (name) =>
                  Bestiary.getCreatureFromBestiarySync(name) as Record<
                      string,
                      unknown
                  >
          )
        : [];

/**
 * Store what was changed of a layout; `undefined` takes something out. What else it has may have been
 * changed since, and is kept.
 */
export async function saveLayout(
    plugin: StatBlockPlugin,
    id: string,
    changes: Partial<Layout>
): Promise<boolean> {
    const { settings, manager } = plugin;
    const i = settings.layouts.findIndex((l) => l.id === id);
    const current = i >= 0 ? settings.layouts[i] : manager.getLayout(id);
    if (!current) return false;
    const layout: DefaultLayout = { ...fastCopy(current), ...fastCopy(changes) };
    for (const key of Object.keys(changes) as (keyof Layout)[])
        if (changes[key] === undefined) delete layout[key];
    if (i >= 0) {
        settings.layouts.splice(i, 1, layout);
        manager.updateLayout(id, layout);
    } else {
        if (!DefaultLayouts.some((l) => l.id === id)) return false; // deleted
        layout.edited = true;
        settings.defaultLayouts[id] = layout;
        manager.updateDefaultLayout(id, layout);
    }
    await plugin.saveSettings();
    layoutChanged(plugin, id);
    return true;
}

/** Add a layout to start from, with a name that isn't taken; returns its ID. */
export async function addLayout(plugin: StatBlockPlugin): Promise<string> {
    const { settings, manager } = plugin;
    const names = manager.getAllLayouts().map((l) => l.name);
    let name = "New layout";
    for (let n = 2; names.includes(name); n++) name = `New layout ${n}`;
    const title = { ...blockGenerator("heading"), properties: ["name"] };
    const layout: Layout = { name, id: nanoid(), blocks: [title] };
    settings.layouts.push(layout);
    manager.addLayout(layout);
    await plugin.saveSettings();
    return layout.id;
}

/** Statblocks on screen are drawn again. */
export function layoutChanged(plugin: StatBlockPlugin, id: string) {
    plugin.app.workspace.trigger("fantasy-statblocks:layout-changed", id);
}
