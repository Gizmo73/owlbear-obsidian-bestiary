<script lang="ts">
    import type { Monster } from "index";
    import type { JavaScriptItem } from "src/layouts/layout.types";
    import type StatBlockPlugin from "src/main";

    import { getContext } from "svelte";
    import type { EditingOptions } from "src/editing";
    import { showProblem } from "../problem";
    import type { Writable } from "svelte/store";

    export let block: JavaScriptItem;

    const monsterStore = getContext<Writable<Monster>>("monster");
    let monster = $monsterStore;
    monsterStore.subscribe((m) => (monster = m));
    let plugin = getContext<StatBlockPlugin>("plugin");

    const editing: EditingOptions | undefined = getContext<any>("renderer")
        ?.rendererParameters?.editing;

    const render = (div: HTMLElement) => {
        if (block.code) {
            try {
                const func = new Function("monster", "property", block.code);
                const htmlElement = func.call(undefined, monster, plugin);
                if (htmlElement instanceof HTMLElement) {
                    div.appendChild(htmlElement);
                }
            } catch (e) {
                if (editing) {
                    editing.failed(block, e);
                    return;
                }
                console.error(e);
                showProblem(div, {
                    line: null,
                    text: "",
                    message: `A JavaScript block in this layout failed: ${(e as Error).message}`
                });
            }
        }
    };
</script>

<div class="statblock-javascript" use:render />

<style>
</style>
