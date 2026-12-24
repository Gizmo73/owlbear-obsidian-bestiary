import type { StatblockItemMap } from "src/layouts/layout.types";
import { nanoid } from "src/util/util";

type Unset<T extends keyof StatblockItemMap> = Omit<
    StatblockItemMap[T],
    "type" | "id" | "properties"
> & { properties?: string[] };

/** What a new block of each type starts with. */
const NEW_BLOCKS: { [T in keyof StatblockItemMap]: () => Unset<T> } = {
    group: () => ({ properties: [], nested: [] }),
    inline: () => ({ properties: [], nested: [] }),
    heading: () => ({ properties: [], size: 1 }),
    subheading: () => ({ properties: [] }),
    property: () => ({ properties: [] }),
    saves: () => ({ properties: [] }),
    traits: () => ({ properties: [] }),
    spells: () => ({ properties: [] }),
    image: () => ({ properties: [] }),
    table: () => ({ properties: [], headers: [], calculate: true }),
    abilities: () => ({
        properties: ["stats"],
        savesProperty: "saves",
        conditioned: true
    }),
    text: () => ({ properties: [], text: null }),
    ifelse: () => ({ conditions: [] }),
    collapse: () => ({
        heading: null,
        hasRule: false,
        conditioned: false,
        nested: [blockGenerator("group")],
        open: false
    }),
    javascript: () => ({ conditioned: false, code: "" }),
    layout: () => ({ layout: null }),
    action: () => ({ icon: "clapperboard" })
};

export function blockGenerator<T extends keyof StatblockItemMap>(
    type: T
): StatblockItemMap[T] {
    return { type, id: nanoid(), ...NEW_BLOCKS[type]() } as StatblockItemMap[T];
}
