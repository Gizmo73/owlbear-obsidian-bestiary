<script lang="ts">
    import type { Monster } from "../../../index";
    import { getContext } from "svelte";
    import { scriptFailed, withScript } from "../script";
    import type { PropertyItem } from "../../layouts/layout.types";
    import { slugify, stringify } from "../../util/util";
    import TextContentHolder from "./TextContentHolder.svelte";

    export let monster: Monster;
    export let item: PropertyItem;

    let property = stringify(monster[item.properties[0]], 0, ", ", false);
    let display = item.display ?? item.properties[0];

    if (item.callback) {
        try {
            property =
                withScript(["monster"], item.callback, (run) => run(monster)) ??
                property;
        } catch (e) {
            scriptFailed(e, item, "callback", getContext("renderer"));
        }
    }
    if (!item.conditioned && !`${property}`.length) {
        property = item.fallback ?? "-";
    }

    $: cssClass = item.doNotAddClass ? "" : slugify(item.properties[0]);
</script>

{#if !item.conditioned || (item.conditioned && `${property}`.length)}
    <div class="line {cssClass}">
        <span class="property-name">{display}</span>
        <TextContentHolder {property} />
    </div>
{/if}

<style>
    .line {
        line-height: var(--active-property-line-height);
        display: block;
        font-family: var(--active-property-font);
        color: var(--active-property-font-color);
        font-variant: var(--active-property-font-variant);
        font-size: var(--active-property-font-size);
        font-weight: var(--active-property-font-weight);
    }
    .property-name {
        margin: 0;
        margin-right: 0.25em;
        display: inline;
        font-family: var(--active-property-name-font);
        color: var(--active-property-name-font-color);
        font-variant: var(--active-property-name-font-variant);
        font-size: var(--active-property-name-font-size);
        font-weight: var(--active-property-name-font-weight);
    }
</style>
