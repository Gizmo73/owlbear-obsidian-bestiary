<script lang="ts">
    import type { Monster } from "index";
    import type { AbilitiesItem } from "src/layouts/layout.types";
    import { abilityModifier, signed } from "../../../shared/creature";
    import { ABILITY_TABLE } from "../../../shared/layouts";

    export let monster: Monster;
    export let item: AbilitiesItem;

    const ABILITIES = [
        "strength",
        "dexterity",
        "constitution",
        "intelligence",
        "wisdom",
        "charisma"
    ];

    const values = monster[item.properties[0] as keyof Monster];
    const stats: unknown[] = Array.isArray(values) ? values : [];

    /** "dexterity", "Dex" and "DEX save" are all Dexterity. */
    const saves = new Map<string, unknown>();
    const listed = monster[
        (item.savesProperty || "saves") as keyof Monster
    ] as unknown;
    for (const save of [listed ?? []].flat()) {
        if (!save || typeof save !== "object") continue;
        for (const [name, value] of Object.entries(save)) {
            if (value === null || value === "") continue;
            saves.set(name.trim().slice(0, 3).toLowerCase(), value);
        }
    }

    const show = (value: unknown) => {
        const n = Number(value);
        return Number.isFinite(n) ? signed(n) : String(value ?? "");
    };
    const cells = ABILITIES.map((ability, i) => {
        const short = ability.slice(0, 3);
        const has = stats[i] !== undefined && stats[i] !== null;
        const modifier = has ? abilityModifier(stats[i]) : "";
        return {
            label: short[0].toUpperCase() + short.slice(1),
            modifier: has ? show(modifier) : "",
            save: saves.has(short)
                ? show(saves.get(short))
                : has
                  ? show(modifier)
                  : ""
        };
    });
    const rows = [cells.slice(0, 3), cells.slice(3)];

    const size = (
        key: "labelSize" | "headerSize" | "textSize" | "gap" | "padding"
    ) => item[key] ?? ABILITY_TABLE[key];
    const style = [
        `--ability-label: ${item.labelColor || "var(--statblock-rule-color)"}`,
        `--ability-header: ${item.headerColor || "var(--statblock-primary-color)"}`,
        `--ability-text: ${item.textColor || "var(--statblock-primary-color)"}`,
        `--ability-modifier: ${item.modifierColor || "transparent"}`,
        `--ability-save: ${item.saveColor || "transparent"}`,
        `--ability-label-size: ${size("labelSize")}em`,
        `--ability-header-size: ${size("headerSize")}em`,
        `--ability-text-size: ${size("textSize")}em`,
        `--ability-gap: ${size("gap")}px`,
        `--ability-padding: ${size("padding")}px`
    ].join("; ");
</script>

{#if stats.length}
    <table class="statblock-abilities" {style}>
        <colgroup>
            {#each Array(9) as _}
                <col style="width: {100 / 9}%" />
            {/each}
        </colgroup>
        <tr>
            {#each Array(3) as _}
                <th></th>
                <th>Mod</th>
                <th>Save</th>
            {/each}
        </tr>
        {#each rows as row}
            <tr>
                {#each row as { label, modifier, save }}
                    <td class="label">{label}</td>
                    <td class="modifier">{modifier}</td>
                    <td class="save">{save}</td>
                {/each}
            </tr>
        {/each}
    </table>
{/if}

<style>
    table.statblock-abilities {
        border-collapse: collapse;
        width: 100%;
        table-layout: fixed;
        border: var(--ability-gap) solid var(--statblock-background-color);
        box-sizing: border-box;
    }
    table.statblock-abilities th,
    table.statblock-abilities td {
        padding: var(--ability-padding);
        border: var(--ability-gap) solid var(--statblock-background-color);
        text-align: center !important;
        vertical-align: middle;
        box-sizing: border-box;
        white-space: nowrap;
    }
    table.statblock-abilities th {
        color: var(--ability-header);
        font-size: var(--ability-header-size);
    }
    table.statblock-abilities td {
        color: var(--ability-text);
        font-size: var(--ability-text-size);
    }
    table.statblock-abilities td.label {
        color: var(--ability-label);
        font-size: var(--ability-label-size);
        font-weight: bold;
    }
    table.statblock-abilities td.modifier {
        background-color: var(--ability-modifier);
    }
    table.statblock-abilities td.save {
        background-color: var(--ability-save);
    }
</style>
