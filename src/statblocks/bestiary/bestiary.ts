import fastCopy from "fast-copy";
import type { Monster } from "index";
import type StatBlockPlugin from "src/main";
import { Watcher } from "src/watcher/watcher";
import { stringify } from "src/util/util";
import type { EventRef, Events, Workspace } from "obsidian";

declare module "obsidian" {
    interface Workspace {
        trigger(name: "fantasy-statblocks:bestiary:resolved"): void;
        trigger(name: "fantasy-statblocks:bestiary:updated"): void;
        trigger(
            name: "fantasy-statblocks:bestiary:creature-added",
            creature: Monster
        ): void;
        trigger<T extends string>(
            name: `fantasy-statblocks:bestiary:indexed:${T}`
        ): void;
        trigger<T extends string>(
            name: `fantasy-statblocks:bestiary:sorted:${T}`,
            values: Array<Monster>
        ): void;
        on(
            name: `fantasy-statblocks:bestiary:creature-added`,
            callback: (creature: Monster) => void
        ): EventRef;
        on<T extends string>(
            name: `fantasy-statblocks:bestiary:indexed:${T}`,
            callback: () => void
        ): EventRef;
        on<T extends string>(
            name: `fantasy-statblocks:bestiary:sorted:${T}`,
            callback: (values: Array<Monster>) => void
        ): EventRef;
    }
}

class BestiaryClass {
    #bestiary: Map<string, Monster> = new Map();
    #local: Map<string, Monster> = new Map();
    #ephemeral: Map<string, Monster> = new Map();

    #resolved = false;

    #indices: Map<string, Map<string, Set<string>>> = new Map();

    #sorters: Map<string, (a: Monster, b: Monster) => number> = new Map();
    #sorted: Map<string, Array<Monster>> = new Map();

    getSortedBy(field: string): Array<Monster> {
        return this.#sorted.get(field) ?? [];
    }
    onSortedBy(
        field: string,
        cb: (values: Array<Monster>) => void
    ): () => void {
        let ref = this.#events.on(
            `fantasy-statblocks:bestiary:sorted:${field}`,
            (values) => cb(values)
        );

        return () => {
            this.#events.offref(ref);
        };
    }

    registerSorter(
        field: string,
        compareFn: (a: Monster, b: Monster) => number
    ) {
        if (!this.#sorters.has(field)) {
            this.#sorters.set(field, compareFn);
        }
        this.#triggerSort(field);
    }

    #triggerSort(...fields: string[]) {
        if (!this.isResolved()) return;
        setTimeout(() => {
            for (const field of fields.length
                ? fields
                : this.#sorters.keys()) {
                this.#sorted.set(
                    field,
                    this.getBestiaryCreatures().sort((a, b) =>
                        this.#sorters.get(field)(a, b)
                    )
                );
                this.#events.trigger(
                    `fantasy-statblocks:bestiary:sorted:${field}`,
                    this.getSortedBy(field)
                );
            }
        }, 0);
    }

    getIndices() {
        return this.#indices;
    }
    getIndex(field: string): Map<string, Set<string>> {
        return this.#indices.get(field) ?? new Map();
    }
    registerIndex(field: string) {
        if (this.#indices.has(field)) return;
        this.#indices.set(field, new Map());
    }

    onIndexUpdated(index: string, callback: () => void): () => void {
        if (!this.#indices.has(index)) return () => {};
        let ref: EventRef = this.#events.on(
            `fantasy-statblocks:bestiary:indexed:${index}`,
            () => callback()
        );

        return () => {
            this.#events.offref(ref);
        };
    }
    #events: Workspace;
    initialize(plugin: StatBlockPlugin) {
        this.registerIndex("source");
        this.registerSorter("name", (a, b) => a.name.localeCompare(b.name));

        this.#events = plugin.app.workspace;

        Watcher.initialize(plugin).load();

        plugin.addCommand({
            id: "parse-frontmatter",
            name: "Parse Frontmatter for Creatures",
            callback: () => {
                Watcher.start(true);
            }
        });
        plugin.register(() => Watcher.unload());

        for (const [, creature] of plugin.settings.monsters) {
            this.addLocalCreature(creature);
        }
    }

    /** The values a creature has for a field, as they are in its index. */
    #indexValues(creature: Monster, field: string): string[] {
        return [creature[field]].flat().map((value) => stringify(value));
    }
    #addToIndex(creature: Monster) {
        setTimeout(() => {
            for (const [field, map] of this.#indices) {
                if (!(field in creature)) continue;
                for (const value of this.#indexValues(creature, field)) {
                    if (!map.has(value)) map.set(value, new Set());
                    map.get(value).add(creature.name);
                }
                this.#events.trigger(
                    `fantasy-statblocks:bestiary:indexed:${field}`
                );
            }
        }, 0);
    }
    #removeFromIndex(creature: Monster | undefined) {
        if (!creature) return;
        setTimeout(() => {
            for (const [field, map] of this.#indices) {
                if (!(field in creature)) continue;
                for (const value of this.#indexValues(creature, field)) {
                    const names = map.get(value);
                    names?.delete(creature.name);
                    if (names && !names.size) map.delete(value);
                }
                this.#events.trigger(
                    `fantasy-statblocks:bestiary:indexed:${field}`
                );
            }
        }, 0);
    }

    hasLocal(name: string) {
        return this.#local.has(name);
    }
    getLocal(name: string) {
        return this.#local.get(name);
    }
    isLocal(name: string) {
        return (
            this.#local.has(name) &&
            this.#bestiary.get(name) === this.#local.get(name)
        );
    }
    /** The creature by this name is now this one. */
    #show(creature: Monster) {
        this.#removeFromIndex(this.#bestiary.get(creature.name));
        this.#bestiary.set(creature.name, creature);
        this.#addToIndex(creature);
    }
    addLocalCreature(creature: Monster) {
        if (!creature.name) return;
        this.#local.set(creature.name, creature);
        this.#show(creature);
        this.#triggerUpdatedCallbacks();
        this.#triggerSort();
    }
    removeLocalCreature(name: string) {
        if (this.isLocal(name)) {
            this.#removeFromIndex(this.#local.get(name));
            this.#bestiary.delete(name);
        }
        this.#local.delete(name);
        if (this.#ephemeral.has(name)) this.#show(this.#ephemeral.get(name));
        this.#triggerUpdatedCallbacks();
        this.#triggerSort();
    }
    addEphemeralCreature(creature: Monster) {
        if (!creature.name) return;
        this.#ephemeral.set(creature.name, creature);
        this.#show(creature);
        this.#events.trigger(
            "fantasy-statblocks:bestiary:creature-added",
            creature
        );
        this.#triggerSort();
        this.#triggerUpdatedCallbacks();
    }
    /**
     * @param path Only remove it if it came from this note (another note may have the same creature).
     */
    removeEphemeralCreature(name: string, path?: string) {
        const creature = this.#ephemeral.get(name);
        if (path && creature?.path !== path) return;
        this.#removeFromIndex(this.#bestiary.get(name));
        this.#bestiary.delete(name);
        this.#ephemeral.delete(name);
        // A creature saved in settings shows again under that name.
        if (this.#local.has(name)) this.#show(this.#local.get(name));
        this.#triggerUpdatedCallbacks();
        this.#triggerSort();
    }

    removeCreatures(...names: string[]) {
        for (const name of names) {
            if (this.isLocal(name)) {
                this.removeLocalCreature(name);
            } else {
                this.removeEphemeralCreature(name);
            }
        }
    }

    isResolved() {
        return this.#resolved;
    }
    setResolved(resolved: boolean) {
        this.#resolved = resolved;
        if (resolved) {
            this.#events.trigger("fantasy-statblocks:bestiary:resolved");

            this.#triggerUpdatedCallbacks();
            this.#triggerSort();
        }
    }

    onResolved(callback: () => void): () => void {
        let ref: EventRef;
        if (this.isResolved()) {
            callback();
        } else {
            ref = this.#events.on("fantasy-statblocks:bestiary:resolved", () =>
                callback()
            );
        }
        return () => {
            if (!ref) return;
            this.#events.offref(ref);
        };
    }
    /** Calls back on every change; also right away if there is something to read already. */
    onUpdated(callback: () => void): () => void {
        const ref = this.#events.on("fantasy-statblocks:bestiary:updated", () =>
            callback()
        );
        if (this.isResolved()) callback();
        return () => this.#events.offref(ref);
    }

    #triggerUpdatedCallbacks() {
        if (this.isResolved()) {
            this.#events.trigger("fantasy-statblocks:bestiary:updated");
        }
    }
    size() {
        return this.#bestiary.size;
    }

    getBestiary() {
        return this.#bestiary;
    }
    getBestiaryCreatures(): Monster[] {
        return Array.from(this.#bestiary.values());
    }
    getBestiaryNames(): string[] {
        return Array.from(this.#bestiary.keys()).sort();
    }
    hasCreature(name: string): boolean {
        return this.#bestiary.has(name);
    }
    /** The creature and everything it extends, from near to far. */
    #lineage(
        creature: Partial<Monster>,
        path: string[] = []
    ): Partial<Monster>[] {
        const lineage = [creature];
        for (const name of [creature.extends ?? []].flat()) {
            if (typeof name !== "string") continue;
            if (path.includes(name)) {
                console.info(`Circular extend dependency detected in ${path}`);
                continue;
            }
            const extended = this.#bestiary.get(name);
            if (extended) lineage.push(...this.#lineage(extended, [...path, name]));
        }
        return lineage;
    }
    getExtensions(creature: Partial<Monster>): Partial<Monster>[] {
        return fastCopy(this.#lineage(creature));
    }
    getExtensionNames(creature: Partial<Monster>): string[] {
        return this.#lineage(creature).map(({ name }) => name);
    }

    /** As `getCreatureFromBestiarySync`, once every note has been read. */
    async getCreatureFromBestiary(
        name: string
    ): Promise<Partial<Monster> | null> {
        await new Promise<void>((resolve) => this.onResolved(resolve));
        return this.getCreatureFromBestiarySync(name);
    }
    /** The creature with everything it extends filled in, or null if there is none by this name. */
    getCreatureFromBestiarySync(name: string): Partial<Monster> | null {
        if (!this.isResolved())
            throw new Error("The bestiary is not fully resolved.");
        const creature = this.#bestiary.get(name);
        if (!creature) return null;
        return Object.assign({}, ...this.getExtensions(creature).reverse());
    }

    /** The creature as it was written, without what it extends. */
    get(name: string) {
        return this.#bestiary.get(name);
    }
}

export const Bestiary = new BestiaryClass();
