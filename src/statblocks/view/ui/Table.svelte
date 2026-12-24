<script lang="ts">
    import type { Monster } from "index";
    import type { TableItem } from "src/layouts/layout.types";
    import { slugify, stringify } from "src/util/util";
    import TextContentHolder from "./TextContentHolder.svelte";

    import { getContext } from "svelte";
    import { scriptFailed, withScript } from "../script";

    export let monster: Monster;
    export let item: TableItem;

    const renderer = getContext("renderer");
    function getMod(stat: number) {
        if (typeof stat != "number") return ``;
        let mod = Math.floor((stat - 10) / 2);
        if (item.modifier?.length) {
            const func = item.modifier.contains("return")
                ? item.modifier
                : `return ${item.modifier}`;
            try {
                mod = new Function("stat", "monster", func)(stat, monster);
            } catch (e) {
                scriptFailed(e, item, "modifier calculation", renderer);
            }
        }
        return `${mod >= 0 ? "+" : "-"}${Math.abs(mod)}`;
    }

    let values: any[] = monster[item.properties[0]] as any[];
    if (!Array.isArray(values)) {
        values = [];
    }

    const valueMap: Map<number, number[]> = new Map();
    for (let index = 0; index < values.length; index++) {
        const value = values[index];
        if (Array.isArray(value)) {
            for (let vIndex = 0; vIndex < value.length; vIndex++) {
                const existing = valueMap.get(vIndex) ?? [];
                existing.push(value[vIndex]);
                valueMap.set(vIndex, existing);
            }
        } else {
            valueMap.set(index, [value]);
        }
    }

    const headers = item.headers ?? [
        ...Array(values.length > 0 ? values.length : 1).keys()
    ];

    $: cssClass = item.doNotAddClass ? "" : slugify(item.properties[0]);
</script>

<div class="statblock-table {cssClass}">
    {#each [...valueMap.entries()].slice(0, headers.length) as [index, values]}
        <div class="table-item">
            <span class="statblock-table-header">{headers[index]}</span>
            {#each values as value}
                <span>
                    <TextContentHolder property={stringify(value)} />
                    {#if item.calculate}
                        <span class="calculated-modifier">
                            {getMod(value)}
                        </span>
                    {/if}
                </span>
            {/each}
        </div>
    {/each}
</div>

<style>
    .statblock-table-header {
        font-weight: var(--active-table-header-font-weight);
    }
    .statblock-table {
        display: flex;
        justify-content: space-evenly;
        align-items: center;
        flex-wrap: wrap;
    }
    .table-item {
        display: flex;
        justify-content: center;
        align-items: center;
        flex-flow: column nowrap;
    }
    .calculated-modifier::before {
        content: "(";
    }
    .calculated-modifier::after {
        content: ")";
    }
</style>
