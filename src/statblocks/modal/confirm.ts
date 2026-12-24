import { type App, Modal, Setting } from "obsidian";

/** Ask before doing something; the answer to `always` is "yes, and don't ask again". */
export async function confirm(
    app: App,
    text: string,
    { yes = "Yes", no = "No", always }: {
        yes?: string;
        no?: string;
        always?: { label: string; chosen: () => void };
    } = {}
): Promise<boolean> {
    return new Promise((resolve) => {
        const modal = new Modal(app);
        let confirmed = false;
        const confirmAndClose = () => {
            confirmed = true;
            modal.close();
        };
        modal.contentEl.createEl("p", { text });
        const buttons = new Setting(modal.contentEl).setClass("no-border-top");
        if (always) {
            buttons.addButton((b) =>
                b.setButtonText(always.label).onClick(() => {
                    always.chosen();
                    confirmAndClose();
                })
            );
        }
        buttons
            .addButton((b) => b.setButtonText(no).onClick(() => modal.close()))
            .addButton((b) =>
                b.setButtonText(yes).setCta().onClick(confirmAndClose)
            );
        modal.onClose = () => resolve(confirmed);
        modal.open();
    });
}
