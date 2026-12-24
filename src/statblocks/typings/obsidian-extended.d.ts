import type { EventRef, TFile } from "obsidian";
import type { Monster, StatblockData } from "index";
import type { API } from "src/api/api";

interface StatblockEvents {
    "fantasy-statblocks:settings-change": [settings: StatblockData];
    "fantasy-statblocks:loaded": [];
    /** A layout was saved in the layout editor. */
    "fantasy-statblocks:layout-changed": [id: string];
    "fantasy-statblocks:bestiary:resolved": [];
    "fantasy-statblocks:bestiary:updated": [];
    "fantasy-statblocks:bestiary:creature-added": [creature: Monster];
    [indexed: `fantasy-statblocks:bestiary:indexed:${string}`]: [];
    [sorted: `fantasy-statblocks:bestiary:sorted:${string}`]: [
        values: Monster[]
    ];
    "dice-roller:loaded": [];
    "hover-link": [link: HoverLinkEvent];
}
interface HoverLinkEvent {
    event: MouseEvent;
    source: string;
    hoverParent: WorkspaceLeaf;
    targetEl: HTMLElement | null;
    linktext: string;
    sourcePath?: string;
}

declare global {
    interface Window {
        FantasyStatblocks: API;
        /** The Dice Roller plugin's API, if it's enabled. */
        DiceRoller?: {
            registerSource(source: string, options: object): void;
            getRollerString(dice: string, source: string): string;
        };
    }
}

declare module "obsidian" {
    interface App {
        plugins: {
            getPlugin<T extends keyof Plugins>(plugin: T): Plugins[T];
        };
        commands: {
            listCommands: () => Command[];
            executeCommandById: (id: string) => boolean;
        };
        setting: {
            close: () => void;
        };
    }
    interface MetadataCache {
        initialized: boolean;
        getLinkSuggestions(): { alias?: string; file: TFile; path: string }[];
    }
    interface Workspace {
        on<T extends keyof StatblockEvents>(
            name: T,
            callback: (...data: StatblockEvents[T]) => void
        ): EventRef;
        trigger<T extends keyof StatblockEvents>(
            name: T,
            ...data: StatblockEvents[T]
        ): void;
    }
    interface WorkspaceLeaf {
        parent: WorkspaceParent;
    }
    interface WorkspaceParent {
        children: WorkspaceLeaf[];
    }
}
