// Running the scripts of a layout: conditions, callbacks and dice.

import { Notice } from "obsidian";
import type { Monster } from "index";
import type StatBlockPlugin from "src/main";
import type { IfElseItem, StatblockItem } from "src/layouts/layout.types";
import type { EditingOptions } from "src/editing";

/** Compile a script with these variables for `use` to run, with a window of its own meanwhile. */
export function withScript<T>(
    variables: string[],
    code: string,
    use: (run: (...values: unknown[]) => any) => T
): T {
    const frame = document.body.createEl("iframe");
    try {
        const script = new (frame.contentWindow as any).Function(
            ...variables,
            code
        );
        return use((...values) => script.call(undefined, ...values));
    } finally {
        frame.remove();
    }
}

/** Say that a script of this block failed: on the block in the layout editor, else with a notice. */
export function scriptFailed(
    error: unknown,
    item: StatblockItem,
    what: string,
    renderer: unknown
) {
    const editing: EditingOptions | undefined = (renderer as any)
        ?.rendererParameters?.editing;
    if (editing) {
        editing.failed(item, error);
        return;
    }
    const fields = "properties" in item ? item.properties.join(", ") : "";
    new Notice(
        `There was an error executing the provided ${what} for [${fields}]\n\n${(error as Error)?.message}`
    );
    console.error(error);
}

/** Which of the conditions is the one to show; -1 for none. */
export function shownCondition(
    item: IfElseItem,
    monster: Monster,
    plugin: StatBlockPlugin,
    failed: (error: unknown) => void
): number {
    const conditions = item.conditions ?? [];
    return conditions.findIndex(({ condition }, i) => {
        if (!condition?.length) return i === conditions.length - 1;
        try {
            return (
                withScript(["monster", "plugin"], condition, (run) =>
                    run(monster, plugin)
                ) == true
            );
        } catch (e) {
            failed(e);
            return false;
        }
    });
}
