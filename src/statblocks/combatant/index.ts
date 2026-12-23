import type { Monster } from "index";
import {
    type Component,
    ItemView,
    MarkdownView,
    type WorkspaceLeaf,
    debounce,
    ExtraButtonComponent,
    SearchComponent
} from "obsidian";
import { Bestiary } from "src/bestiary/bestiary";
import type StatBlockPlugin from "src/main";
import { MonsterSuggestionModal } from "src/util/creature";
import { Watcher } from "src/watcher/watcher";

export const CREATURE_VIEW = "fantasy-statblocks-creature-pane";

export class CreatureView extends ItemView {
    topEl = this.contentEl.createDiv("creature-view-top-pane");
    statblockEl = this.contentEl.createDiv("creature-statblock-container");
    constructor(leaf: WorkspaceLeaf, public plugin: StatBlockPlugin) {
        super(leaf);
        this.load();
        this.containerEl.addClasses([
            "fantasy-statblocks",
            "creature-view-container"
        ]);
        this.containerEl.on(
            "mouseover",
            "a.internal-link",
            debounce((event) => {
                this.plugin.app.workspace.trigger("hover-link", {
                    event,
                    source: this.plugin.manifest.id,
                    hoverParent: this.leaf,
                    targetEl: event.target as HTMLAnchorElement,
                    linktext: (event.target as HTMLAnchorElement).dataset.href
                });
            }, 10)
        );
        this.containerEl.on("click", "a.internal-link", (ev) =>
            this.app.workspace.openLinkText(
                (ev.target as HTMLAnchorElement).dataset.href,
                "fantasy-statblocks"
            )
        );
    }
    onload() {
        const search = new SearchComponent(this.topEl).setPlaceholder(
            "Find a creature"
        );
        const suggester = new MonsterSuggestionModal(
            this.plugin.app,
            search,
            Bestiary.getBestiaryCreatures()
        );
        // Creatures added while the pane is open have to turn up in its search too.
        const refresh = debounce(() => {
            suggester.items = Bestiary.getBestiaryCreatures();
            // Mid-search: look again, so a creature that just arrived is listed without retyping.
            const { inputEl } = search;
            if (inputEl.value && inputEl.ownerDocument.activeElement === inputEl)
                inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        }, 100);
        search.inputEl.addEventListener("focus", () => this.#saveOpenNotes());
        for (const event of ["resolved", "updated"] as const) {
            this.registerEvent(
                // @ts-ignore both are declared, but not as one overload
                this.app.workspace.on(
                    `fantasy-statblocks:bestiary:${event}`,
                    refresh
                )
            );
        }
        suggester.onSelect(async (v) => {
            if (v) {
                await this.render(v.item);
                search.setValue("");
            }
        });
        new ExtraButtonComponent(this.topEl)
            .setIcon("cross")
            .setTooltip("Close Statblock")
            .onClick(async () => {
                await this.render();
                search.setValue("");
            });
    }
    /**
     * Obsidian saves a note a couple of seconds after the last keystroke, and creatures are read from
     * saved notes. Going to the search saves them now, so one that was just written can be found.
     */
    async #saveOpenNotes() {
        for (const { view } of this.app.workspace.getLeavesOfType("markdown")) {
            if (!(view instanceof MarkdownView) || !view.file) continue;
            if (!Watcher.pathContainsFile(view.file)) continue;
            try {
                const saved = await this.app.vault.cachedRead(view.file);
                if (view.getViewData() !== saved) await view.save();
            } catch (e) {
                console.error(e);
            }
        }
    }
    #statblock: Component | null = null;
    async render(creature?: Partial<Monster>) {
        if (this.#statblock) this.removeChild(this.#statblock);
        this.#statblock = null;
        this.statblockEl.empty();
        if (!creature) {
            this.statblockEl.createEl("em", {
                text: "Select a creature to view it here."
            });
            return;
        }
        const statblock = this.plugin.api.render(creature, this.statblockEl);
        this.#statblock = this.addChild(statblock);
    }

    getDisplayText(): string {
        return "Combatant";
    }
    getIcon(): string {
        return "skull";
    }
    getViewType(): string {
        return CREATURE_VIEW;
    }
}
