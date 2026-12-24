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
import { getModalForBlock } from "src/settings/layout/blocks/ui/block";
import StatBlockRenderer from "src/view/statblock";
import { DefaultLayoutCSSProperties } from "src/layouts/layout.css";
import fastCopy from "fast-copy";

/** What colours, fonts and sizes are unless a layout sets them. */
export const styleDefaults: Record<string, string | null> =
    DefaultLayoutCSSProperties;

export interface EditingOptions {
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

/** The older editor's window with everything a block has, scripts included. */
export function openBlockOptions(
    plugin: StatBlockPlugin,
    block: StatblockItem,
    layout: string,
    saved: (block: StatblockItem) => void
) {
    const modal = getModalForBlock(plugin, block, layout);
    const close = modal.onClose.bind(modal);
    modal.onClose = () => {
        close();
        if (modal.saved) saved(modal.block);
    };
    modal.open();
}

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
 * Store a layout's blocks, and its colours if they were changed (else undefined).
 * What else it has may have been changed since, and is kept.
 */
export async function saveLayout(
    plugin: StatBlockPlugin,
    id: string,
    blocks: StatblockItem[],
    css?: Record<string, unknown>
): Promise<boolean> {
    const { settings, manager } = plugin;
    const i = settings.layouts.findIndex((l) => l.id === id);
    const current = i >= 0 ? settings.layouts[i] : manager.getLayout(id);
    if (!current) return false;
    const layout: DefaultLayout = {
        ...fastCopy(current),
        blocks: fastCopy(blocks)
    };
    if (css) layout.cssProperties = fastCopy(css);
    if (css && !Object.keys(css).length) delete layout.cssProperties;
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

/** Statblocks on screen are drawn again. */
export function layoutChanged(plugin: StatBlockPlugin, id: string) {
    plugin.app.workspace.trigger("fantasy-statblocks:layout-changed", id);
}
