import {
    App,
    ButtonComponent,
    Modal,
    normalizePath,
    Notice,
    Platform,
    PluginSettingTab,
    setIcon,
    Setting,
    TFolder
} from "obsidian";

import type StatBlockPlugin from "src/main";
import LayoutEditor from "./layout/LayoutEditor.svelte";
import { layoutChanged } from "src/editing";

import fastCopy from "fast-copy";

import { FolderInputSuggest } from "@javalent/utilities";
import type { Monster } from "index";
import { DefaultLayouts } from "src/layouts";
import { Layout5e } from "src/layouts/basic 5e/basic5e";
import type { DefaultLayout, Layout } from "src/layouts/layout.types";
import { DICE_ROLLER_SOURCE, EXPECTED_AVERAGE } from "src/main";
import { RestoreLayoutsModal } from "../../plugin/layout-backups";
import {
    FIELD_DEFAULTS,
    PLACEHOLDERS,
    fieldDefault
} from "../../shared/fields";
import { LineBreaksModal } from "../../plugin/line-breaks";
import { layoutState } from "../../shared/layouts";
import FantasyStatblockModal from "src/modal/modal";
import { nanoid } from "src/util/util";
import { Watcher } from "src/watcher/watcher";
import Creatures from "./creatures/Creatures.svelte";
import { EditMonsterModal } from "./modal";

export default class StatblockSettingTab extends PluginSettingTab {
    results: Partial<Monster>[] = [];
    filter!: Setting;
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
            this.generateAdvancedSettings(containerEl.createDiv());

            this.generateLayouts(
                containerEl.createDiv("statblock-settings-layouts")
            );

            this.generateMonsters(containerEl.createDiv());

            const div = containerEl.createDiv("coffee");
            div.createEl("a", {
                href: "https://www.buymeacoffee.com/valentine195"
            }).createEl("img", {
                attr: {
                    src: "https://img.buymeacoffee.com/button-api/?text=Buy me a coffee&emoji=☕&slug=valentine195&button_colour=e3e7ef&font_colour=262626&font_family=Inter&outline_colour=262626&coffee_colour=ff0000"
                }
            });
        } catch (e) {
            console.error(e);
            new Notice(
                "There was an error displaying the settings tab for 5e Statblocks."
            );
        }
    }
    generateAdvancedSettings(container: HTMLDivElement) {
        container.empty();
        new Setting(container).setHeading().setName("Advanced Settings");

        new Setting(container)
            .setName("Try to Save Data Atomically")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "This will cause to plugin to save data to a temporary file before saving the actual data file in an attempt to prevent data loss."
                    });
                    e.createEl("br");
                    e.createSpan({
                        text: "This can cause issues sometimes when using sync services."
                    });
                    e.createEl("br");
                    const warning = e.createDiv();
                    setIcon(warning.createDiv(), "warning");
                    warning.createSpan({
                        attr: {
                            style: "color: var(--text-error)"
                        },
                        text: "This setting is currently disabled."
                    });
                })
            )
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.atomicWrite)
                    .onChange(async (v) => {
                        this.plugin.settings.atomicWrite = v;
                        await this.plugin.saveSettings();
                    })
            );
    }

    generateTopSettings(container: HTMLDivElement) {
        container.empty();
        new Setting(container).setHeading().setName("General Settings");
        /* new Setting(container)
            .setName("Enable Export to PNG")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: 'Add "Export to PNG" button by default. Use '
                    });
                    e.createEl("code", { text: "export: false" });
                    e.createSpan({
                        text: " to disable per-statblock."
                    });
                })
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t.setValue(this.plugin.settings.useDice).onChange(async (v) => {
                    this.plugin.settings.useDice = v;
                    await this.plugin.saveSettings();
                })
            ); */
        new Setting(container)
            .setName("Integrate Dice Roller")
            .setDesc(
                createFragment((e) => {
                    if (this.plugin.diceRollerInstalled) {
                        e.createSpan({
                            text: "Add Dice Roller dice to statblocks by default. Use "
                        });
                        e.createEl("code", { text: "dice: false" });
                        e.createSpan({
                            text: " to disable per-statblock."
                        });
                    } else {
                        e.createSpan({
                            text: "This setting is only usable with the Dice Roller plugin enabled."
                        });
                    }
                })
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
                createFragment((e) => {
                    if (this.plugin.diceRollerInstalled) {
                        e.createSpan({
                            text: "Roll graphical dice inside statblocks by default. Use "
                        });
                        e.createEl("code", { text: "render: false" });
                        e.createSpan({
                            text: " to disable per-statblock."
                        });
                    } else {
                        e.createSpan({
                            text: "This setting is only usable with the Dice Roller plugin enabled."
                        });
                    }
                })
            )
            .setDisabled(!this.plugin.diceRollerInstalled)
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.renderDice)
                    .onChange(async (v) => {
                        this.plugin.settings.renderDice = v;
                        if (this.plugin.diceRollerInstalled) {
                            window.DiceRoller.registerSource(
                                DICE_ROLLER_SOURCE,
                                {
                                    showDice: true,
                                    shouldRender:
                                        this.plugin.settings.renderDice,
                                    showFormula: false,
                                    showParens: false,
                                    expectedValue: EXPECTED_AVERAGE
                                }
                            );
                        }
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
                b.setButtonText("Find notes").onClick(() => {
                    new LineBreaksModal(
                        this.app,
                        this.plugin.host.layoutBackups.folder
                    ).open();
                })
            );
        new Setting(additionalContainer)
            .setName("Enable Debug Messages")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Debug messages will be displayed by the file parser."
                    });
                })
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
                let folders = this.app.vault
                    .getAllLoadedFiles()
                    .filter(
                        (f) =>
                            f instanceof TFolder &&
                            !this.plugin.settings.paths.includes(f.path)
                    );

                text.setPlaceholder("/");
                const modal = new FolderInputSuggest(this.app, text, [
                    ...(folders as TFolder[])
                ]);

                modal.onSelect(async ({ item }) => {
                    path = normalizePath(item.path);
                    text.setValue(item.path);
                });

                text.inputEl.onblur = async () => {
                    const v = text.inputEl.value?.trim()
                        ? text.inputEl.value.trim()
                        : "/";
                    path = normalizePath(v);
                };
            })
            .addExtraButton((b) => {
                b.setIcon("plus-with-circle").onClick(async () => {
                    if (!path || !path.length) return;
                    this.plugin.settings.paths.push(normalizePath(path));
                    await this.plugin.saveSettings();
                    await Watcher.reparseVault();
                    await this.generateParseSettings(containerEl);
                });
            });

        const paths = additionalContainer.createDiv("additional");
        for (const path of this.plugin.settings.paths) {
            new Setting(paths).setName(path).addExtraButton((b) =>
                b.setIcon("trash").onClick(async () => {
                    this.plugin.settings.paths =
                        this.plugin.settings.paths.filter((p) => p != path);

                    await this.plugin.saveSettings();
                    await Watcher.reparseVault();
                    await this.generateParseSettings(containerEl);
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
            const { files } = inputFile;
            if (!files?.length) return;
            try {
                const { files } = inputFile;
                if (!files?.length) return;
                for (const file of Array.from(files)) {
                    await new Promise<void>((resolve, reject) => {
                        const reader = new FileReader();

                        reader.onload = async (event) => {
                            try {
                                const layout: Layout = JSON.parse(
                                    event.target?.result as string
                                );
                                if (!layout) {
                                    reject(
                                        new Error("Invalid layout imported")
                                    );
                                    return;
                                }
                                if (!layout?.name) {
                                    reject(
                                        new Error(
                                            "Invalid layout imported: layout does not have a name"
                                        )
                                    );
                                    return;
                                }

                                if (!layout?.blocks) {
                                    reject(
                                        new Error(
                                            "Invalid layout imported: no blocks defined in layout."
                                        )
                                    );
                                    return;
                                }
                                if (!layout.diceParsing) {
                                    layout.diceParsing = [];
                                }

                                layout.id = nanoid();

                                if (
                                    !this.plugin.settings.alwaysImport &&
                                    layout.blocks.find(
                                        (b) => b.type == "javascript"
                                    ) &&
                                    !(await confirm(this.plugin))
                                ) {
                                    resolve();
                                }
                                this.plugin.settings.layouts.push(
                                    this.getDuplicate(layout)
                                );
                                resolve();
                            } catch (e) {
                                reject(e);
                            }
                        };
                        reader.readAsText(file);
                    }).catch((e) => {
                        new Notice(
                            `There was an error importing the layout: \n\n${e}`
                        );
                        console.error(e);
                    });
                }
                await this.plugin.saveSettings();
                inputFile.value = "";
                this.buildCustomLayouts(layoutContainer, containerEl);
            } catch (e) {}
        };

        importFile.addButton((b) => {
            b.setIcon("upload");
            b.buttonEl.addClass("statblock-file-upload");
            b.buttonEl.appendChild(inputFile);
            b.onClick(() => inputFile.click());
        });
        new Setting(statblockCreatorContainer)
            .setName("Add New Layout")
            .addButton((b) =>
                b
                    .setIcon("plus-with-circle")
                    .setTooltip("Add New Layout")
                    .onClick(() => {
                        const modal = new CreateStatblockModal(this.plugin);
                        modal.onClose = async () => {
                            if (!modal.saved) return;
                            const l = this.getDuplicate(modal.layout);
                            this.plugin.settings.layouts.push(l);
                            this.plugin.manager.addLayout(l);
                            await this.plugin.saveSettings();
                            this.buildCustomLayouts(
                                layoutContainer,
                                containerEl
                            );
                        };
                        modal.open();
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
                for (const layout of this.plugin.manager.getAllLayouts()) {
                    d.addOption(layout.id, layout.name);
                }

                if (
                    !this.plugin.settings.default ||
                    !this.plugin.manager
                        .getAllLayouts()
                        .find(({ id }) => id == this.plugin.settings.default)
                ) {
                    this.plugin.settings.default = Layout5e.id;
                    await this.plugin.saveSettings();
                }

                d.setValue(this.plugin.settings.default ?? Layout5e.id);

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
            .setName("Show Advanced Options")
            .setDesc("Show advanced options when editing layout blocks.")
            .addToggle((t) =>
                t
                    .setValue(this.plugin.settings.showAdvanced)
                    .onChange(async (v) => {
                        this.plugin.settings.showAdvanced = v;
                        await this.plugin.saveSettings();
                    })
            );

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
    getDuplicate(layout: Layout): Layout {
        if (
            !this.plugin.manager
                .getAllLayouts()
                .find((l) => l.name == layout.name)
        )
            return { ...fastCopy(layout), id: nanoid() };
        const names = this.plugin.manager
            .getSortedLayoutNames()
            .filter((name) => name.contains(`${layout.name} Copy`));

        let temp = `${layout.name} Copy`;

        let name = temp;
        let index = 1;
        while (names.includes(name)) {
            name = `${temp} (${index})`;
            index++;
        }
        const copy: Partial<DefaultLayout> = fastCopy(layout);
        delete copy.edited;
        delete copy.removed;
        return { ...(copy as Layout), name, id: nanoid() };
    }
    buildCustomLayouts(
        layoutContainer: HTMLDivElement,
        outerContainer: HTMLDivElement
    ) {
        layoutContainer.empty();

        for (const layout of this.plugin.manager.getAllDefaultLayouts()) {
            if (!this.plugin.manager.isListed(layout)) continue;

            const setting = new Setting(layoutContainer)
                .setName(layout.name)
                .addExtraButton((b) => {
                    b.setIcon("pencil")
                        .setTooltip("Edit")
                        .setDisabled(Platform.isMobile)
                        .onClick(() => {
                            this.plugin.app.setting.close();
                            this.plugin.host.editLayout(layout.id);
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("palette")
                        .setTooltip("Colours and other options")
                        .onClick(() => {
                            const modal = new CreateStatblockModal(
                                this.plugin,
                                layout
                            );
                            modal.onClose = async () => {
                                if (!modal.saved) return;

                                (modal.layout as DefaultLayout).edited = true;
                                this.plugin.settings.defaultLayouts[layout.id] =
                                    modal.layout;

                                await this.plugin.saveSettings();
                                this.plugin.manager.updateDefaultLayout(
                                    layout.id,
                                    modal.layout
                                );
                                layoutChanged(this.plugin, layout.id);
                                this.generateLayouts(outerContainer);
                            };
                            modal.open();
                        });
                });
            if (layout.edited) {
                setting.addExtraButton((b) =>
                    b.setIcon("undo").onClick(async () => {
                        const defLayout = DefaultLayouts.find(
                            ({ id }) => id == layout.id
                        )!;
                        delete this.plugin.settings.defaultLayouts[layout.id];
                        await this.plugin.saveSettings();
                        this.plugin.manager.updateDefaultLayout(
                            layout.id,
                            defLayout
                        );
                        this.generateLayouts(outerContainer);
                    })
                );
            }

            setting
                .addExtraButton((b) => {
                    b.setIcon("duplicate-glyph")
                        .setTooltip("Create Copy")
                        .onClick(async () => {
                            const dupe = this.getDuplicate(layout);
                            this.plugin.settings.layouts.push(dupe);
                            await this.plugin.saveSettings();
                            this.plugin.manager.addLayout(dupe);

                            this.buildCustomLayouts(
                                layoutContainer,
                                outerContainer
                            );
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("import-glyph")
                        .setTooltip("Export as JSON")
                        .onClick(() => {
                            const link = createEl("a");
                            const file = new Blob([JSON.stringify(layout)], {
                                type: "json"
                            });
                            const url = URL.createObjectURL(file);
                            link.href = url;
                            link.download = `${layout.name}.json`;
                            link.click();
                            URL.revokeObjectURL(url);
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("trash")
                        .setTooltip("Delete")
                        .onClick(async () => {
                            layout.removed = true;
                            this.plugin.settings.builtInLayouts =
                                this.plugin.settings.builtInLayouts.filter(
                                    (id) => id !== layout.id
                                );
                            this.plugin.settings.defaultLayouts[layout.id] =
                                layout;
                            await this.plugin.saveSettings();
                            this.generateLayouts(outerContainer);
                        });
                });
        }
        for (const layout of this.plugin.settings.layouts) {
            new Setting(layoutContainer)
                .setName(layout.name)
                .addExtraButton((b) => {
                    b.setIcon("pencil")
                        .setTooltip("Edit")
                        .setDisabled(Platform.isMobile)
                        .onClick(() => {
                            this.plugin.app.setting.close();
                            this.plugin.host.editLayout(layout.id);
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("palette")
                        .setTooltip("Colours and other options")
                        .onClick(() => {
                            const modal = new CreateStatblockModal(
                                this.plugin,
                                layout
                            );
                            modal.onClose = async () => {
                                if (!modal.saved) return;
                                if (
                                    DefaultLayouts.find(
                                        ({ id }) => id == layout.id
                                    )
                                ) {
                                    (modal.layout as DefaultLayout).edited =
                                        true;
                                }
                                this.plugin.settings.layouts.splice(
                                    this.plugin.settings.layouts.indexOf(
                                        layout
                                    ),
                                    1,
                                    modal.layout
                                );

                                await this.plugin.saveSettings();
                                this.plugin.manager.updateLayout(
                                    layout.id,
                                    modal.layout
                                );
                                layoutChanged(this.plugin, layout.id);
                                this.generateLayouts(outerContainer);
                            };
                            modal.open();
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("duplicate-glyph")
                        .setTooltip("Create Copy")
                        .onClick(async () => {
                            const dupe = this.getDuplicate(layout);
                            this.plugin.settings.layouts.push(dupe);
                            await this.plugin.saveSettings();
                            this.plugin.manager.addLayout(dupe);
                            this.buildCustomLayouts(
                                layoutContainer,
                                outerContainer
                            );
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("import-glyph")
                        .setTooltip("Export as JSON")
                        .onClick(() => {
                            const link = createEl("a");
                            const file = new Blob([JSON.stringify(layout)], {
                                type: "json"
                            });
                            const url = URL.createObjectURL(file);
                            link.href = url;
                            link.download = `${layout.name}.json`;
                            link.click();
                            URL.revokeObjectURL(url);
                        });
                })
                .addExtraButton((b) => {
                    b.setIcon("trash")
                        .setTooltip("Delete")
                        .onClick(async () => {
                            this.plugin.settings.layouts =
                                this.plugin.settings.layouts.filter(
                                    (l) => l !== layout
                                );
                            await this.plugin.saveSettings();
                            this.plugin.manager.removeLayout(layout.id);

                            this.generateLayouts(outerContainer);
                        });
                });
        }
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

class CreateStatblockModal extends FantasyStatblockModal {
    creator!: LayoutEditor;
    layout: Layout;
    saved: boolean = false;
    constructor(
        public plugin: StatBlockPlugin,
        layout: Layout = {
            name: "Layout",
            blocks: [],
            id: nanoid()
        }
    ) {
        super(plugin);
        this.layout = fastCopy(layout);
        this.modalEl.addClasses(["mod-sidebar-layout", "mod-settings"]);
        this.contentEl.addClass("vertical-tabs-container");
    }

    onOpen() {
        this.display();
    }

    display() {
        this.titleEl.createSpan({ text: "Create Layout" });
        this.creator = new LayoutEditor({
            target: this.contentEl,
            props: {
                layout: this.layout,
                plugin: this.plugin
            }
        });

        this.creator.$on("saved", () => {
            this.saved = true;
            this.close();
        });
        this.creator.$on("cancel", () => {
            this.close();
        });
    }
}

class ConfirmModal extends FantasyStatblockModal {
    saved: boolean = false;
    constructor(public filtered: number, plugin: StatBlockPlugin) {
        super(plugin);
    }
    onOpen() {
        this.titleEl.setText("Are you sure?");
        this.contentEl.createEl("p", {
            text: `This will delete ${this.filtered} creatures. This cannot be undone.`
        });
        new Setting(this.contentEl)
            .setClass("no-border-top")
            .addButton((b) => {
                b.setIcon("checkmark")
                    .setCta()
                    .onClick(() => {
                        this.saved = true;
                        this.close();
                    });
            })
            .addExtraButton((b) =>
                b.setIcon("cross").onClick(() => {
                    this.close();
                })
            );
    }
}
async function confirm(plugin: StatBlockPlugin): Promise<boolean> {
    return new Promise((resolve, reject) => {
        try {
            const modal = new ConfirmImport(plugin);
            modal.onClose = () => {
                resolve(modal.confirmed);
            };
            modal.open();
        } catch (e) {
            reject();
        }
    });
}
class ConfirmImport extends FantasyStatblockModal {
    confirmed: boolean = false;
    constructor(public plugin: StatBlockPlugin) {
        super(plugin);
    }
    async display() {
        this.contentEl.empty();
        this.contentEl.addClass("confirm-modal");
        this.contentEl.createEl("p", {
            text: "This Layout includes JavaScript blocks. JavaScript blocks can execute code in your vault, which could cause loss or corruption of data."
        });
        this.contentEl.createEl("p", {
            text: "Are you sure you want to import this layout?"
        });

        const buttonContainerEl = this.contentEl.createDiv(
            "confirm-buttons-container"
        );
        buttonContainerEl.createEl("a").createEl("small", {
            cls: "dont-ask",
            text: "Import and don't ask again"
        }).onclick = async () => {
            this.confirmed = true;
            this.plugin.settings.alwaysImport = true;
            this.close();
        };

        const buttonEl = buttonContainerEl.createDiv("confirm-buttons");
        new ButtonComponent(buttonEl)
            .setButtonText("Import")
            .setCta()
            .onClick(() => {
                this.confirmed = true;
                this.close();
            });
        buttonEl.createEl("a").createEl("small", {
            cls: "dont-ask",
            text: "Cancel"
        }).onclick = () => {
            this.close();
        };
    }
    onOpen() {
        this.display();
    }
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
