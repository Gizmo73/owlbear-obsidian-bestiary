// A collapsible panel section; whether it's open is remembered in this browser.

import { esc, getSectionOpen } from "../common";

/** `hint` is the short line shown beside the title while the section is closed. */
export function section(id: string, title: string, hint: string, body: string): string {
  return `<details class="sec" data-sec="${id}" ${getSectionOpen(id) ? "open" : ""}>
    <summary><span class="sec-title">${esc(title)}</span>${hint ? `<span class="sec-hint">${esc(hint)}</span>` : ""}</summary>
    <div class="sec-body">${body}</div>
  </details>`;
}
