// A box to write JavaScript in, with what it does for the creature shown under it.

import { Modal, setIcon, type App } from "obsidian";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { HighlightStyle, bracketMatching, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView, drawSelection, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import type { Outcome } from "./layout-checks";

export interface CodeOptions {
  code: string;
  /** What it's for, for the larger window and screen readers. */
  title: string;
  change(code: string): void;
  check(code: string): Outcome;
}

/** Obsidian's own colours for code, so it follows the theme. */
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword], color: "var(--code-keyword)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--code-string)" },
  { tag: [t.number, t.bool, t.null], color: "var(--code-value)" },
  { tag: t.comment, color: "var(--code-comment)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--code-function)" },
  { tag: t.propertyName, color: "var(--code-property)" },
  { tag: t.operator, color: "var(--code-operator)" },
  { tag: t.punctuation, color: "var(--code-punctuation)" },
]);

/** The caller destroys the view when the box goes. */
export function codeBox(app: App, parent: HTMLElement, options: CodeOptions, large = false): EditorView {
  const box = parent.createDiv("layout-editor-code");
  const outcome = createDiv({ cls: "layout-editor-outcome", attr: { role: "status" } });
  let checking = 0;
  const show = () => {
    const { ok, text } = options.check(view.state.doc.toString());
    outcome.setText(text);
    outcome.toggleClass("is-error", ok === false);
    outcome.toggleClass("is-good", ok === true);
  };
  const view = new EditorView({
    parent: box,
    state: EditorState.create({
      doc: options.code,
      extensions: [
        ...(large ? [lineNumbers()] : []),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        javascript(),
        syntaxHighlighting(colours),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": options.title }),
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          options.change(update.state.doc.toString());
          window.clearTimeout(checking);
          checking = window.setTimeout(() => box.isConnected && show(), 400);
        }),
      ],
    }),
  });
  if (!large) {
    const enlarge = box.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Larger window" } });
    setIcon(enlarge, "maximize-2");
    enlarge.addEventListener("click", () => new CodeModal(app, view, options).open());
  }
  parent.append(outcome);
  show();
  return view;
}

/** The same script in a window of its own. What's typed goes through the small box. */
class CodeModal extends Modal {
  private view: EditorView | null = null;
  constructor(app: App, private small: EditorView, private options: CodeOptions) {
    super(app);
  }
  onOpen() {
    this.titleEl.setText(this.options.title);
    this.modalEl.addClass("layout-editor-code-modal");
    const change = (code: string) => this.small.dispatch({ changes: { from: 0, to: this.small.state.doc.length, insert: code } });
    this.view = codeBox(this.app, this.contentEl, { ...this.options, code: this.small.state.doc.toString(), change }, true);
    this.view.focus();
  }
  onClose() {
    this.view?.destroy();
    this.contentEl.empty();
  }
}
