import type { Problem } from "../../shared/problems";

/** Say what's wrong where the statblock would have been. */
export function showProblem(el: HTMLElement, { line, text, message }: Problem) {
    const box = el.createDiv("statblock-problem");
    if (line !== null) {
        box.createDiv({
            cls: "statblock-problem-title",
            text: `Statblock: problem on line ${line}`
        });
        box.createEl("code", { text: text.trim() || "(empty line)" });
    } else {
        box.createDiv({
            cls: "statblock-problem-title",
            text: "Statblock: something went wrong"
        });
    }
    box.createDiv({ text: message });
}
