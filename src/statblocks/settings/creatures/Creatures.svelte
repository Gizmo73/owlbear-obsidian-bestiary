<script lang="ts">
    import { Bestiary } from "src/bestiary/bestiary";
    import Pagination from "./Pagination.svelte";
    import Creature from "./Creature.svelte";
    import type StatBlockPlugin from "src/main";
    import Filters from "./filters/Filters.svelte";
    import { NONE, NameFilter, SourcesFilter } from "./filters/filters";
    import { prepareSimpleSearch } from "obsidian";
    import type { Monster } from "index";
    import { derived, writable } from "svelte/store";
    import { onDestroy, setContext } from "svelte";
    import { confirm } from "src/modal/confirm";

    export let plugin: StatBlockPlugin;

    setContext("plugin", plugin);

    export let backgroundColor: string;
    export let paddingTop: string;

    const creatures = writable(Bestiary.getBestiaryCreatures());
    onDestroy(
        Bestiary.onSortedBy("name", (values) => {
            $creatures = values;
        })
    );

    const slice = writable(50);
    const page = writable(1);
    const filtered = derived(
        [creatures, NameFilter, SourcesFilter],
        ([creatures, name, sources]) => {
            const search = name.length ? prepareSimpleSearch(name) : null;
            return creatures.filter((creature) => {
                if (search && !search(creature.name)) return false;
                if (!sources.length) return true;
                const own = [creature.source ?? []].flat().filter((s) => s);
                return own.length
                    ? own.some((s) => sources.includes(s))
                    : sources.includes(NONE);
            });
        }
    );

    const remove = async () => {
        if (!$filtered.length) return;
        if (
            await confirm(
                plugin.app,
                `Are you sure you want to delete ${$filtered.length} creature${$filtered.length === 1 ? "" : "s"}?`
            )
        ) {
            await plugin.deleteMonsters(...$filtered.map((m) => m.name));
        }
    };

    const pages = derived([slice, filtered], ([slice, filtered]) =>
        Math.ceil(filtered.length / slice)
    );
    // Filtered to fewer pages than the one that was open.
    $: if ($page > Math.max($pages, 1)) $page = Math.max($pages, 1);
    const sliced = derived(
        [filtered, slice, page],
        ([filtered, slice, page]) => {
            return filtered.slice((page - 1) * slice, page * slice);
        }
    );
</script>

<div class="bestiary-container">
    <div
        class="filters-container"
        style="background-color: {backgroundColor}; top: -{paddingTop};"
    >
        <Filters on:remove={remove} />
        <div class="setting-item-description">
            {$filtered.length || "No"} creature{$filtered.length === 1
                ? ""
                : "s"}
        </div>
    </div>
    <div class="creatures-container">
        {#each $sliced as item (item.name)}
            <Creature {item} />
        {/each}
    </div>
    <div class="pagination-container">
        <Pagination {slice} {page} {pages} />
    </div>
</div>

<style scoped>
    .bestiary-container {
        display: flex;
        flex-flow: column;
        gap: 1rem;
    }
    .filters-container {
        display: flex;
        flex-flow: column nowrap;
        gap: 0.25rem;
    }
</style>
