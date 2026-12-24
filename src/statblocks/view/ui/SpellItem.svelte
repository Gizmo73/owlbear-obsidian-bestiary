<script lang="ts">
    import TextContentHolder from "./TextContentHolder.svelte";

    type Spell = { level?: string; spells: string };
    export let spell: Spell;
    export let first = false;
    export let last = false;
</script>

<ul class="spell-item" class:first class:last>
    {#if !spell.level}
        <span class="spell-line">
            <TextContentHolder property={spell.spells} />
        </span>
    {:else}
        <li class="spell-line">
            <span class="spell-level">
                <TextContentHolder property={`${spell.level}:`} />
            </span>
            <span class="spells">
                <TextContentHolder property={spell.spells} />
            </span>
        </li>
    {/if}
</ul>

<style scoped>
    ul.spell-item {
        margin: 0;
    }
    ul.spell-item.first {
        margin-top: revert;
    }
    ul.spell-item.last {
        margin-bottom: revert;
    }
    .spells {
        font-style: italic;
    }
</style>
