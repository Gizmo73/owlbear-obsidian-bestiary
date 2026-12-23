import type { Monster } from "index";
import {
    type Component,
    ItemView,
    type WorkspaceLeaf,
    debounce,
    ExtraButtonComponent,
    SearchComponent
} from "obsidian";
import { Bestiary } from "src/bestiary/bestiary";
import type StatBlockPlugin from "src/main";
import { MonsterSuggestionModal } from "src/util/creature";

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
        const refresh = debounce(
            () => (suggester.items = Bestiary.getBestiaryCreatures()),
            100
        );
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
