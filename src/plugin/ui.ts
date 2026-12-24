// Small things the views and windows share.

import { setIcon, type App, type EventRef } from "obsidian";

export function iconButton(parent: HTMLElement, icon: string, label: string, click: (event: MouseEvent) => void, enabled = true): HTMLButtonElement {
  const button = parent.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
  setIcon(button, icon);
  button.disabled = !enabled;
  button.addEventListener("click", click);
  return button;
}

/** "1 note", "2 notes", "3 parties" */
export const count = (n: number, what: string) => `${n} ${n === 1 ? what : `${what.replace(/y$/, "ie")}s`}`;

/** Of a script; `ok`: whether it does something for the creature shown, null if there's nothing to tell yet. */
export interface Outcome {
  ok: boolean | null;
  text: string;
}
export function showOutcome(el: HTMLElement, { ok, text }: Outcome) {
  el.setText(text);
  el.toggleClass("is-error", ok === false);
  el.toggleClass("is-good", ok === true);
}

/** Workspace events of the statblock code, which Obsidian's types don't know. */
export const onWorkspace = <T extends unknown[]>(app: App, event: string, callback: (...args: T) => void): EventRef =>
  (app.workspace as unknown as { on(name: string, f: (...args: T) => void): EventRef }).on(event, callback);

/** Sent when the bestiary has been read, and when a creature in it changes. */
export const BESTIARY_EVENTS = ["fantasy-statblocks:bestiary:resolved", "fantasy-statblocks:bestiary:updated"];
