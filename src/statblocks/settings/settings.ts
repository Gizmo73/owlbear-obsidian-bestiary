import {
    App,
    Modal,
    normalizePath,
    Notice,
    Platform,
    PluginSettingTab,
    Setting,
    TFolder
} from "obsidian";

import type StatBlockPlugin from "src/main";
import { addLayout } from "src/editing";

import fastCopy from "fast-copy";

import { FolderInputSuggest } from "@javalent/utilities";
import { DefaultLayouts } from "src/layouts";
import { Layout5e } from "src/layouts/basic 5e/basic5e";
import type { DefaultLayout, Layout } from "src/layouts/layout.types";
import { RestoreLayoutsModal } from "../../plugin/layout-backups";
import {
    FIELD_DEFAULTS,
    PLACEHOLDERS,
    fieldDefault
} from "../../shared/fields";
import {
    convertEnvironments,
    convertLineBreaks
} from "../../plugin/convert-notes";
import { scripts } from "../../shared/layout-scripts";
import type { Block } from "../../shared/layout-tree";
import { layoutState } from "../../shared/layouts";
import { confirm } from "src/modal/confirm";
import { getDiceParsingDefaults } from "src/parser/dice-parsing";
import { nanoid } from "src/util/util";
import { Watcher } from "src/watcher/watcher";
import Creatures from "./creatures/Creatures.svelte";
import { EditMonsterModal } from "./modal";

export default class StatblockSettingTab extends PluginSettingTab {
    $UI!: Creatures;
    constructor(app: App, private plugin: StatBlockPlugin) {
        super(app, plugin.host);
    }

    async display(): Promise<void> {
        try {
            let { containerEl } = this;

            containerEl.empty();

            containerEl.addClass("statblock-settings");

            containerEl.createEl("h2", { text: "Statblocks" });

            this.generateTopSettings(containerEl.createDiv());
            this.generateParseSettings(containerEl.createDiv());

            this.generateLayouts(
                containerEl.createDiv("statblock-settings-layouts")
            );

            this.generateMonsters(containerEl.createDiv());

            const credit = containerEl.createDiv("statblock-credit");
            credit.appendText("Statblocks are based on ");
            credit.createEl("a", {
                href: "https://github.com/javalent/fantasy-statblocks",
                text: "Fantasy Statblocks"
            });
            credit.appendText(" by Jeremy Valentine. ");
            credit.createEl("a", {
                href: "https://www.buymeacoffee.com/valentine195",
                text: "Buy them a coffee"
            });
        } catch (e) {
            console.error(e);
            new Notice(
                "There was an error displaying the statblock settings."
            );
        }
    }
    generateTopSettings(container: HTMLDivElement) {
        container.empty();
        new Setting(container).setHeading().setName("General Settings");
        new Setting(container)
            .setName("Integrate Dice Roller")
            .setDesc(
                this.describeDice(
                    "Add Dice Roller dice to statblocks by default.",
                    "dice: false"
                )
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t.setValue(this.plugin.settings.useDice).onChange(async (v) => {
                    this.plugin.settings.useDice = v;
                    await this.plugin.saveSettings();
                })
            );
        new Setting(container)
            .setName("Render Dice Rolls")
            .setDesc(
                this.describeDice(
                    "Roll graphical dice inside statblocks by default.",
                    "render: false"
                )
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.renderDice)
                    .onChange(async (v) => {
                        this.plugin.settings.renderDice = v;
                        this.plugin.setUpDiceRoller();
                        await this.plugin.saveSettings();
                    })
            );
        new Setting(container)
            .setName("Try to Render Wikilinks")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "The plugin will attempt to detect wikilinks inside Statblocks."
                    });
                    e.createEl("br");
                    e.createEl("strong", {
                        text: "Please note: these links will not be added to the graph."
                    });
                })
            )
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.tryToRenderLinks)
                    .onChange(async (v) => {
                        this.plugin.settings.tryToRenderLinks = v;
                        await this.plugin.saveSettings();
                    })
            );
    }
    describeDice(text: string, off: string): DocumentFragment | string {
        if (!this.plugin.diceRollerInstalled)
            return "This setting is only usable with the Dice Roller plugin enabled.";
        return createFragment((e) => {
            e.appendText(`${text} Use `);
            e.createEl("code", { text: off });
            e.appendText(" to disable per-statblock.");
        });
    }
    generateParseSettings(containerEl: HTMLDivElement) {
        containerEl.empty();
        const additionalContainer = containerEl.createDiv(
            "statblock-additional-container"
        );
        new Setting(additionalContainer).setHeading().setName("Note Parsing");
        new Setting(additionalContainer)
            .setName("Automatically Parse Frontmatter for Creatures")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "The plugin will watch the vault for creatures defined in note frontmatter."
                    });
                    e.createEl("br");
                    e.createEl("br");
                    e.createSpan({
                        text: `The "Parse Frontmatter for Creatures" command can also be used.`
                    });
                })
            )
            .addToggle((t) => {
                t.setValue(this.plugin.settings.autoParse).onChange(
                    async (v) => {
                        this.plugin.settings.autoParse = v;
                        if (v) {
                            Watcher.start();
                        }
                        await this.plugin.saveSettings();
                    }
                );
            });
        new Setting(additionalContainer)
            .setName("Convert \\n to Line Breaks")
            .setDesc(
                "In quoted text, a line break (Shift+Enter) shows as a line break. This replaces every \\n already in your statblocks with a real one. You'll see which notes change first."
            )
            .addButton((b) =>
                b
                    .setButtonText("Find notes")
                    .onClick(() =>
                        convertLineBreaks(
                            this.app,
                            this.plugin.host.layoutBackups.folder
                        )
                    )
            );
        new Setting(additionalContainer)
            .setName("Copy Environments Into Statblocks")
            .setDesc(
                "Gives each statblock without an environment the one in its note's frontmatter, so the Bestiary view reads it from the statblock. You'll see which notes change first."
            )
            .addButton((b) =>
                b
                    .setButtonText("Find notes")
                    .onClick(() =>
                        convertEnvironments(
                            this.app,
                            this.plugin.host.layoutBackups.folder
                        )
                    )
            );
        new Setting(additionalContainer)
            .setName("Enable Debug Messages")
            .setDesc(
                "Debug messages will be displayed by the file parser."
            )
            .addToggle((t) =>
                t.setValue(this.plugin.settings.debug).onChange(async (v) => {
                    this.plugin.settings.debug = v;
                    Watcher.setDebug();
                    await this.plugin.saveSettings();
                })
            );
        let path: string;
        new Setting(additionalContainer)
            .setName("Bestiary Folder")
            .setDesc(
                "The plugin will only parse notes inside these folders and their children."
            )
            .addText(async (text) => {
                const folders = this.app.vault
                    .getAllLoadedFiles()
                    .filter(
                        (f): f is TFolder =>
                            f instanceof TFolder &&
                            !this.plugin.settings.paths.includes(f.path)
                    );

                text.setPlaceholder("/");
                const modal = new FolderInputSuggest(this.app, text, folders);

                modal.onSelect(async ({ item }) => {
                    path = normalizePath(item.path);
                    text.setValue(item.path);
                });

                text.inputEl.onblur = async () => {
                    path = normalizePath(text.inputEl.value.trim() || "/");
                };
            })
            .addExtraButton((b) => {
                b.setIcon("plus-with-circle").onClick(async () => {
                    if (!path) return;
                    if (!this.plugin.settings.paths.includes(path))
                        this.plugin.settings.paths.push(path);
                    await this.plugin.saveSettings();
                    Watcher.start();
                    this.generateParseSettings(containerEl);
                });
            });

        const paths = additionalContainer.createDiv("additional");
        for (const path of this.plugin.settings.paths) {
            new Setting(paths).setName(path).addExtraButton((b) =>
                b.setIcon("trash").onClick(async () => {
                    this.plugin.settings.paths =
                        this.plugin.settings.paths.filter((p) => p != path);

                    await this.plugin.saveSettings();
                    Watcher.start();
                    this.generateParseSettings(containerEl);
                })
            );
        }
    }
    generateLayouts(containerEl: HTMLDivElement) {
        containerEl.empty();
        new Setting(containerEl).setHeading().setName("Layouts");

        const statblockCreatorContainer = containerEl.createDiv(
            "statblock-additional-container"
        );
        statblockCreatorContainer
            .createDiv("setting-item")
            .createDiv()
            .appendChild(
                createFragment((el) => {
                    el.createSpan({
                        text: "New statblock layouts can be created and managed here. A specific layout can be used for a creature using the "
                    });
                    el.createEl("code", { text: "layout" });
                    el.createSpan({ text: " parameter." });
                })
            );
        const importFile = new Setting(statblockCreatorContainer)
            .setName("Import From JSON")
            .setDesc("Import a custom layout from a JSON file.");
        const inputFile = createEl("input", {
            attr: {
                type: "file",
                name: "layout",
                accept: ".json",
                multiple: true
            }
        });
        inputFile.onchange = async () => {
            for (const file of Array.from(inputFile.files ?? [])) {
                try {
                    await this.importLayout(JSON.parse(await file.text()));
                } catch (e) {
                    new Notice(
                        `There was an error importing ${file.name}:\n\n${e.message}`
                    );
                    console.error(e);
                }
            }
            inputFile.value = "";
            this.buildCustomLayouts(layoutContainer, containerEl);
        };

        importFile.addButton((b) => {
            b.setIcon("upload");
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputFile);
            b.onClick(() => inputFile.click());
        });
        new Setting(statblockCreatorContainer)
            .setName("Add New Layout")
            .setDesc(
                Platform.isMobile
                    ? "Layouts are edited on a computer."
                    : "To start from one you have, use Create Copy beside it instead."
            )
            .addButton((b) =>
                b
                    .setIcon("plus-with-circle")
                    .setTooltip("Add New Layout")
                    .setDisabled(Platform.isMobile)
                    .onClick(async () => {
                        const id = await addLayout(this.plugin);
                        this.plugin.app.setting.close();
                        this.plugin.host.editLayout(id);
                    })
            );

        new Setting(statblockCreatorContainer)
            .setName("Built-in Layouts")
            .setDesc(
                "Add one of the included layouts to your list: D&D 5e, Pathfinder 2e, 13th Age, Fate Core, Daggerheart, and Bunkers & Badasses. Notes that name one keep working without it being in the list."
            )
            .addButton((b) =>
                b.setButtonText("Browse").onClick(() => {
                    new BuiltInLayoutsModal(this.plugin, () =>
                        this.generateLayouts(containerEl)
                    ).open();
                })
            );

        this.generateBackups(statblockCreatorContainer, containerEl);

        const statblockAdditional =
            statblockCreatorContainer.createDiv("additional");
        new Setting(statblockAdditional)
            .setName("Default Layout")
            .setDesc(
                "Change the default statblock layout used, if not specified."
            )
            .addDropdown(async (d) => {
                const { manager, settings } = this.plugin;
                if (
                    !manager
                        .getAllLayouts()
                        .some(({ id }) => id == settings.default)
                ) {
                    settings.default = Layout5e.id;
                    manager.setDefaultLayout(Layout5e.id);
                    await this.plugin.saveSettings();
                }
                for (const { id, name } of manager.getAllLayouts())
                    d.addOption(id, name);
                d.setValue(settings.default);

                d.onChange(async (v) => {
                    // A built-in layout that was the default stays in the list.
                    const { builtInLayouts, default: old } =
                        this.plugin.settings;
                    if (
                        DefaultLayouts.some(({ id }) => id === old) &&
                        !builtInLayouts.includes(old)
                    )
                        builtInLayouts.push(old);
                    this.plugin.settings.default = v;
                    this.plugin.manager.setDefaultLayout(v);
                    await this.plugin.saveSettings();
                });
            });
        new Setting(statblockAdditional)
            .setName("Field Defaults")
            .setDesc(
                "The text added when you pick a field from the suggestions in a statblock."
            )
            .addButton((b) =>
                b
                    .setButtonText("Edit")
                    .onClick(() => new FieldDefaultsModal(this.plugin).open())
            );

        const layoutContainer =
            statblockCreatorContainer.createDiv("additional");

        this.buildCustomLayouts(layoutContainer, containerEl);
    }
    async importLayout(layout: Layout) {
        if (!layout?.name) throw new Error("The layout does not have a name.");
        if (!Array.isArray(layout.blocks))
            throw new Error("No blocks are defined in the layout.");
        layout.diceParsing ??= [];
        const { settings } = this.plugin;
        if (
            !settings.alwaysImport &&
            hasScripts(layout) &&
            !(await confirm(
                this.app,
                `"${layout.name}" includes JavaScript. It can execute code in your vault, which could cause loss or corruption of data. Are you sure you want to import this layout?`,
                {
                    yes: "Import",
                    no: "Cancel",
                    always: {
                        label: "Import and don't ask again",
                        chosen: () => (settings.alwaysImport = true)
                    }
                }
            ))
        )
            return;
        await this.addDuplicate(layout);
    }
    async addDuplicate(layout: Layout) {
        const copy = this.getDuplicate(layout);
        this.plugin.settings.layouts.push(copy);
        this.plugin.manager.addLayout(copy);
        await this.plugin.saveSettings();
    }
    generateBackups(el: HTMLElement, layoutsEl: HTMLDivElement) {
        const backups = this.plugin.host.layoutBackups;
        new Setting(el)
            .setName("Layout Backups")
            .setDesc(
                `Saved to "${backups.folder}" when Obsidian starts and before a layout is changed or deleted. The last 10 of each are kept, plus any you make here.`
            )
            .addButton((b) =>
                b.setButtonText("Back up now").onClick(async () => {
                    const saved = await backups.write(
                        layoutState(this.plugin.settings),
                        "manual"
                    );
                    if (saved) new Notice("Layouts backed up.");
                    else
                        new Notice(
                            "No new backup made: nothing has changed since the last one, or there are no custom layouts."
                        );
                })
            )
            .addButton((b) =>
                b.setButtonText("Restore").onClick(() => {
                    new RestoreLayoutsModal(
                        this.app,
                        backups,
                        this.plugin.settings,
                        async () => {
                            await this.plugin.saveSettings();
                            this.plugin.manager.initialize(
                                this.plugin.settings
                            );
                            this.generateLayouts(layoutsEl);
                        }
                    ).open();
                })
            );
    }
    /** A copy with an ID of its own, and a name of its own if it's taken. */
    getDuplicate(layout: Layout): Layout {
        const { edited, removed, updatable, version, ...copy } = fastCopy(
            layout
        ) as DefaultLayout;
        const names = this.plugin.manager.getAllLayouts().map((l) => l.name);
        let name = layout.name;
        for (let n = 0; names.includes(name); n++)
            name = `${layout.name} Copy${n ? ` (${n})` : ""}`;
        return { ...copy, name, id: nanoid() };
    }
    buildCustomLayouts(
        layoutContainer: HTMLDivElement,
        outerContainer: HTMLDivElement
    ) {
        layoutContainer.empty();
        const { manager, settings } = this.plugin;

        for (const layout of manager.getAllDefaultLayouts()) {
            if (!manager.isListed(layout)) continue;
            const undo = async () => {
                delete settings.defaultLayouts[layout.id];
                await this.plugin.saveSettings();
                manager.updateDefaultLayout(
                    layout.id,
                    DefaultLayouts.find(({ id }) => id == layout.id)!
                );
            };
            const remove = async () => {
                layout.removed = true;
                settings.builtInLayouts = settings.builtInLayouts.filter(
                    (id) => id !== layout.id
                );
                settings.defaultLayouts[layout.id] = layout;
                await this.plugin.saveSettings();
            };
            this.layoutRow(
                layout,
                layoutContainer,
                outerContainer,
                remove,
                layout.edited ? undo : undefined
            );
        }
        for (const layout of settings.layouts) {
            this.layoutRow(layout, layoutContainer, outerContainer, async () => {
                settings.layouts = settings.layouts.filter((l) => l !== layout);
                manager.removeLayout(layout.id);
                await this.plugin.saveSettings();
            });
        }
    }
    layoutRow(
        layout: Layout,
        layoutContainer: HTMLDivElement,
        outerContainer: HTMLDivElement,
        remove: () => Promise<void>,
        undo?: () => Promise<void>
    ) {
        const row = new Setting(layoutContainer).setName(layout.name);
        const button = (
            icon: string,
            tooltip: string,
            onClick: () => unknown,
            disabled = false
        ) =>
            row.addExtraButton((b) =>
                b
                    .setIcon(icon)
                    .setTooltip(tooltip)
                    .setDisabled(disabled)
                    .onClick(onClick)
            );
        button(
            "pencil",
            "Edit",
            () => {
                this.plugin.app.setting.close();
                this.plugin.host.editLayout(layout.id);
            },
            Platform.isMobile
        );
        if (undo) {
            button("undo", "Undo all changes", async () => {
                await undo();
                this.generateLayouts(outerContainer);
            });
        }
        button("duplicate-glyph", "Create Copy", async () => {
            await this.addDuplicate(layout);
            this.buildCustomLayouts(layoutContainer, outerContainer);
        });
        button("import-glyph", "Export as JSON", () => {
            const href = URL.createObjectURL(
                new Blob([JSON.stringify(layout)], { type: "application/json" })
            );
            createEl("a", {
                href,
                attr: { download: `${layout.name}.json` }
            }).click();
            URL.revokeObjectURL(href);
        });
        button("trash", "Delete", async () => {
            await remove();
            this.generateLayouts(outerContainer);
        });
    }

    generateMonsters(containerEl: HTMLDivElement) {
        containerEl.empty();
        new Setting(containerEl).setHeading().setName("Bestiary");
        const additionalContainer = containerEl.createDiv(
            "statblock-additional-container statblock-monsters"
        );
        new Setting(additionalContainer)
            .setName("Add Creature")
            .addButton((b) => {
                b.setIcon("plus-with-circle").onClick(() => {
                    const modal = new EditMonsterModal(this.plugin);
                    modal.onClose = () => {
                        this.generateMonsters(containerEl);
                    };
                    modal.open();
                });
            });

        const ancestor = this.containerEl.closest(".statblock-settings")!;
        const { backgroundColor, paddingTop } = getComputedStyle(ancestor);

        this.$UI = new Creatures({
            target: additionalContainer,
            props: {
                plugin: this.plugin,
                backgroundColor,
                paddingTop
            }
        });
    }
    override hide() {
        this.$UI?.$destroy();
        this.$UI = undefined;
    }
}

/** Does it run code? Not counting the dice rules every layout has. */
function hasScripts({ blocks, diceParsing }: Layout): boolean {
    const known = getDiceParsingDefaults().map(({ parser }) => parser);
    return (
        !scripts(blocks as unknown as Block[]).next().done ||
        diceParsing.some(({ parser }) => parser && !known.includes(parser))
    );
}

/** The included layouts that aren't in the user's list, to add from. */
class BuiltInLayoutsModal extends Modal {
    constructor(private plugin: StatBlockPlugin, private changed: () => void) {
        super(plugin.app);
    }
    onOpen() {
        this.titleEl.setText("Built-in layouts");
        this.contentEl.empty();
        const { manager, settings } = this.plugin;
        const hidden = manager
            .getAllDefaultLayouts()
            .filter((layout) => !manager.isListed(layout));
        if (!hidden.length) {
            this.contentEl.createEl("p", { text: "They're all in your list." });
        }
        for (const layout of hidden) {
            new Setting(this.contentEl).setName(layout.name).addButton((b) =>
                b.setButtonText("Add").onClick(async () => {
                    layout.removed = false;
                    if (!layout.edited) {
                        delete settings.defaultLayouts[layout.id];
                    }
                    if (!settings.builtInLayouts.includes(layout.id)) {
                        settings.builtInLayouts.push(layout.id);
                    }
                    await this.plugin.saveSettings();
                    this.changed();
                    this.onOpen();
                })
            );
        }
    }
}

class FieldDefaultsModal extends Modal {
    constructor(private plugin: StatBlockPlugin) {
        super(plugin.app);
    }
    onOpen() {
        this.titleEl.setText("Field defaults");
        const { contentEl } = this;
        const own = this.plugin.settings.fieldDefaults;
        contentEl.empty();
        contentEl.createEl("p", {
            text: "These are filled in for the creature when you pick the field:"
        });
        const list = contentEl.createEl("ul");
        for (const [key, meaning] of Object.entries(PLACEHOLDERS)) {
            const li = list.createEl("li");
            li.createEl("code", { text: `{${key}}` });
            li.appendText(` ${meaning}`);
        }
        let name = "";
        new Setting(contentEl)
            .setName("Add a field")
            .addText((t) =>
                t.setPlaceholder("lair_actions").onChange((v) => (name = v))
            )
            .addButton((b) =>
                b.setButtonText("Add").onClick(async () => {
                    const field = name.trim();
                    if (!field || field in own || field in FIELD_DEFAULTS)
                        return;
                    own[field] = fieldDefault(field);
                    await this.plugin.saveSettings();
                    this.onOpen();
                })
            );
        const fields = new Set([
            ...Object.keys(own),
            ...Object.keys(FIELD_DEFAULTS)
        ]);
        for (const field of fields) {
            const text = fieldDefault(field, own);
            const setting = new Setting(contentEl)
                .setName(field)
                .setClass("statblock-field-default")
                .addTextArea((t) => {
                    t.inputEl.rows = Math.min(8, text.split("\n").length + 1);
                    t.setValue(text).onChange(async (v) => {
                        if (!v.trim() || v === FIELD_DEFAULTS[field])
                            delete own[field];
                        else own[field] = v;
                        await this.plugin.saveSettings();
                    });
                });
            if (field in own) {
                setting.addExtraButton((b) =>
                    b
                        .setIcon(field in FIELD_DEFAULTS ? "rotate-ccw" : "trash")
                        .setTooltip(
                            field in FIELD_DEFAULTS ? "Use the original" : "Remove"
                        )
                        .onClick(async () => {
                            delete own[field];
                            await this.plugin.saveSettings();
                            this.onOpen();
                        })
                );
            }
        }
    }
}
