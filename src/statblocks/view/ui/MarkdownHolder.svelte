<script lang="ts">
    import { MarkdownRenderer } from "obsidian";
    import type { Layout, MarkdownableItem } from "src/layouts/layout.types";
    import type StatBlockPlugin from "src/main";

    import { getContext } from "svelte";
    import { scriptFailed, withScript } from "../script";
    import type StatBlockRenderer from "../statblock";
    import type { Monster } from "index";
    import { Linkifier } from "src/parser/linkify";
    import { parseForDice } from "src/parser/dice-parsing";
    import type { Writable } from "svelte/store";
    import { stringify } from "src/util/util";

    export let property: string;

    property =
        typeof property === "string"
            ? Linkifier.stringifyLinks(property)
            : property;

    const context = getContext<string>("context");
    const renderer = getContext<StatBlockRenderer>("renderer");
    let item = getContext<MarkdownableItem>("item");
    let canDice = getContext<boolean>("dice");

    let parseDice = item.dice;
    const monsterStore = getContext<Writable<Monster>>("monster");
    let monster = $monsterStore;
    monsterStore.subscribe((m) => (monster = m));
    let plugin = getContext<StatBlockPlugin>("plugin");
    let layout = getContext<Layout>("layout");

    let split: Array<{ text: string; original?: string } | string> = [property];
    if (canDice && parseDice) {
        if (
            item.diceProperty &&
            item.diceProperty in monster &&
            typeof monster[item.diceProperty] == "string"
        ) {
            split = [{ text: monster[item.diceProperty] as string }];
        } else {
            const parsed = parseForDice(layout, stringify(property), monster);
            if (Array.isArray(parsed)) {
                split = parsed;
            } else {
                split = [parsed];
            }
        }
    }
    if (canDice && item.diceCallback) {
        try {
            const parsed =
                withScript(["monster", "property"], item.diceCallback, (run) =>
                    run(monster, property)
                ) ?? property;
            split = Array.isArray(parsed) ? parsed : [parsed];
        } catch (e) {
            scriptFailed(e, item, "dice callback", renderer);
        }
    }

    property = "";

    for (const dice of split) {
        if (canDice && typeof dice == "object") {
            let diceString;
            let diceText = plugin.getRollerString(dice.text);
            if (dice.original) {
                diceString = `${dice.original} (\`dice: ${diceText}\`)`;
            } else {
                diceString = `\`dice: ${diceText}\``;
            }
            property += diceString;
        } else {
            property += dice;
        }
    }

    const markdown = (node: HTMLElement) => {
        if (property === "-") {
            property = "\\-";
        }
        MarkdownRenderer.render(plugin.app, property, node, context, renderer);
    };
</script>

<div class="statblock-markdown" use:markdown />

<style>
    .statblock-markdown {
        display: inline;
    }
    .statblock-markdown :global(p) {
        display: inline;
    }
    .statblock-markdown :global(p ~ p) {
        display: inline-block;
    }
</style>
