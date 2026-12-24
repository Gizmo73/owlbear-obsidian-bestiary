import { setIcon } from "obsidian";

export const setNodeIcon = (node: HTMLElement, icon: string) => {
    setIcon(node, icon);
};

export const buildLoader = (text: string): HTMLDivElement => {
    const loading = createDiv({
        cls: "statblock-loading"
    });
    setIcon(loading.createDiv("spinner"), "loader-2");
    loading.createEl("em", {
        text
    });
    return loading;
};
