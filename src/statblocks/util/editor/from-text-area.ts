// Apart from util.ts so that the parser workers don't each bundle CodeMirror.
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "src/util/editor/extensions";
import { materialPalenight } from "src/util/editor/theme-dark";
import { basicLightTheme } from "src/util/editor/theme-light";

export function editorFromTextArea(
    textarea: HTMLTextAreaElement,
    facet?: Extension,
    lang: "js" | "yaml" = "js"
) {
    let setup = basicSetup();
    if (document.body.hasClass("theme-dark")) {
        setup.push(materialPalenight);
    } else {
        setup.push(basicLightTheme);
    }
    const extensions = [...setup];
    if (facet) extensions.push(facet);
    let view = new EditorView({
        state: EditorState.create({
            doc: textarea.value,
            extensions
        })
    });
    textarea.parentNode!.appendChild(view.dom);
    textarea.style.display = "none";
    if (textarea.form)
        textarea.form.addEventListener("submit", () => {
            textarea.value = view.state.doc.toString();
        });
    return view;
}
