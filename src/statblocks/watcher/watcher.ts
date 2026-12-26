import {
    Component,
    Notice,
    Platform,
    TAbstractFile,
    TFile,
    TFolder,
    getFrontMatterInfo
} from "obsidian";
import type StatBlockPlugin from "src/main";
// @ts-ignore: a file with this name is imported as a worker (see build-plugin.mjs)
import FSWorker from "./watcher.worker";
import type {
    GetFileCacheMessage,
    FileCacheMessage,
    QueueMessage,
    UpdateEventMessage,
    SaveMessage,
    NoneMessage,
    DebugMessage
} from "./watcher.worker";
import { Bestiary } from "src/bestiary/bestiary";

declare global {
    interface Worker {
        postMessage<T>(message: T, transfer?: Transferable[]): void;
    }
}

class WatcherClass extends Component {
    announce: boolean;
    plugin: StatBlockPlugin;
    get metadataCache() {
        return this.plugin.app.metadataCache;
    }
    get vault() {
        return this.plugin.app.vault;
    }

    /** The notes with creatures in them, and when each was last changed. */
    watchPaths: Map<string, number> = new Map();

    workers: Worker[] = [];
    index = 0;

    queue: Set<string> = new Set();

    setDebug() {
        for (const worker of this.workers) {
            worker.postMessage<DebugMessage>({
                type: "debug",
                data: this.plugin.settings.debug
            });
        }
    }
    initialize(plugin: StatBlockPlugin) {
        this.plugin = plugin;
        return this;
    }
    log(message: string) {
        if (this.plugin.settings.debug)
            console.debug(`Fantasy Statblocks: ${message}`);
    }
    onload() {
        this.registerEvent(
            this.metadataCache.on("changed", (file) => {
                if (!this.plugin.settings.autoParse) return;
                if (!this.statblockIn(file)) {
                    if (this.watchPaths.has(file.path)) this.delete(file.path);
                    return;
                }
                this.log(`Reparsing ${file.name}`);
                this.parsePath(file);
            })
        );
        this.registerEvent(
            this.vault.on("rename", (file, oldPath) => {
                if (!this.plugin.settings.autoParse) return;
                if (!(file instanceof TFile)) return;
                this.log(`Handling rename of ${oldPath} to ${file.path}`);
                if (this.watchPaths.has(oldPath)) this.delete(oldPath);
                // Also when it wasn't watched before: it may have been moved into a bestiary folder.
                this.parsePath(file);
            })
        );
        this.registerEvent(
            this.vault.on("delete", (file) => {
                if (!this.plugin.settings.autoParse) return;
                if (this.watchPaths.has(file.path)) this.delete(file.path);
            })
        );

        const cores = Platform.isIosApp
            ? 2
            : Math.max(Math.ceil(navigator.hardwareConcurrency / 2), 2);
        for (let i = 0; i < cores; i++) {
            const worker: Worker = new FSWorker();
            worker.addEventListener("message", ({ data }) =>
                this.onMessage(worker, data)
            );
            this.workers.push(worker);
        }
        this.setDebug();

        this.plugin.app.workspace.onLayoutReady(() => {
            if (!this.plugin.settings.autoParse) {
                Bestiary.setResolved(true);
                return;
            }
            this.start(true);
        });
    }
    async onMessage(
        worker: Worker,
        message:
            | GetFileCacheMessage
            | UpdateEventMessage
            | NoneMessage
            | SaveMessage
    ) {
        switch (message.type) {
            // The worker got to this path in its queue.
            case "get": {
                this.queue.delete(message.data);
                const file = this.vault.getAbstractFileByPath(message.data);
                const note =
                    file instanceof TFile
                        ? await this.getFileInformation(file).catch((e) =>
                              console.error(e)
                          )
                        : null;
                // Always answer: the worker waits for it before doing anything else.
                worker.postMessage<FileCacheMessage>(note || { type: "file" });
                if (file instanceof TFolder) this.parsePath(file);
                break;
            }
            case "update": {
                const { monsters, path, marked, partial } = message.data;
                const file = this.vault.getAbstractFileByPath(path);
                if (!(file instanceof TFile)) break; // deleted or renamed since
                for (const monster of monsters) monster.path = path;
                Bestiary.setNoteCreatures(path, monsters, { marked, partial });
                this.watchPaths.set(path, monsters[0]?.mtime ?? 0);
                this.log(`Read ${monsters.length} creatures from ${path}`);
                break;
            }
            case "none":
                if (this.watchPaths.has(message.data))
                    this.delete(message.data);
                break;
            case "save":
                this.save();
                break;
        }
    }
    /** A worker is done; the last one to be finishes the bestiary. */
    save() {
        if (this.queue.size) return;
        if (this.startTime) {
            console.info(
                `Fantasy Statblocks: Frontmatter Parsing Complete in ${(
                    (Date.now() - this.startTime) /
                    1000
                ).toLocaleString()} seconds.`
            );
            this.startTime = 0;
        }
        if (this.announce) {
            new Notice("Fantasy Statblocks: Frontmatter Parsing complete.");
            this.announce = false;
        }
        Bestiary.setResolved(true);
    }
    delete(path: string) {
        Bestiary.setNoteCreatures(path, []);
        this.watchPaths.delete(path);
        this.log(`Removing '${path}' from bestiary`);
    }
    startTime: number;
    start(announce = false) {
        Bestiary.setResolved(false);
        this.announce = announce;
        for (const path of this.watchPaths.keys()) this.watchPaths.set(path, 0);
        this.startTime = Date.now();
        console.info("Fantasy Statblocks: Starting Frontmatter Parsing.");
        if (!this.plugin.settings.paths?.length) {
            this.plugin.settings.paths = ["/"];
        }
        for (const path of this.plugin.settings.paths) {
            const folder = this.vault.getAbstractFileByPath(path);
            if (folder) this.parsePath(folder);
        }
        // Nothing to read: no worker will say it's done.
        if (!this.queue.size) this.save();
    }
    pathContainsFile(file: TAbstractFile) {
        const { paths } = this.plugin.settings;
        return (
            !paths.length ||
            paths.some(
                (path) =>
                    path === "/" ||
                    file.path === path ||
                    file.path.startsWith(`${path}/`)
            )
        );
    }
    parsePath(file: TAbstractFile) {
        if (!this.pathContainsFile(file)) return;
        const paths = this.getFiles(file);
        if (!paths.length) return;
        for (const path of paths) this.queue.add(path);
        this.workers[this.index].postMessage<QueueMessage>({
            type: "queue",
            data: paths
        });
        this.index = (this.index + 1) % this.workers.length;
    }
    /**
     * Where to look for creatures in this note. Without the property, in its code blocks, if it has any.
     * Any other value, such as "no" or nothing, means it has no statblock.
     */
    private statblockIn(
        file: TFile
    ): "frontmatter" | "inline" | "unmarked" | null {
        const cache = this.metadataCache.getFileCache(file);
        if (!cache) return null;
        const { frontmatter, sections } = cache;
        if (frontmatter && "statblock" in frontmatter) {
            if (frontmatter.statblock === "inline") return "inline";
            return [true, "true"].includes(frontmatter.statblock)
                ? "frontmatter"
                : null;
        }
        // Saves reading most of the vault.
        const mayHaveCode = ["code", "callout", "blockquote", "list"];
        return !sections || sections.some(({ type }) => mayHaveCode.includes(type))
            ? "unmarked"
            : null;
    }
    async getFileInformation(file: TFile): Promise<FileCacheMessage | null> {
        if (this.watchPaths.get(file.path) === file.stat.mtime) return null;

        const statblock = this.statblockIn(file);
        if (!statblock) return null;
        const content = await this.vault.cachedRead(file);
        if (statblock === "unmarked" && !content.includes("statblock")) {
            if (this.watchPaths.has(file.path)) this.delete(file.path);
            return null;
        }

        return {
            type: "file",
            data: {
                statblock,
                content,
                info: getFrontMatterInfo(content),
                file: {
                    path: file.path,
                    basename: file.basename,
                    mtime: file.stat.mtime
                }
            }
        };
    }
    /** The note itself, or what is directly in the folder. */
    getFiles(file: TAbstractFile): string[] {
        if (file instanceof TFolder) return file.children.map(({ path }) => path);
        return file instanceof TFile && file.extension === "md"
            ? [file.path]
            : [];
    }
    onunload() {
        for (const worker of this.workers) {
            worker.terminate();
        }
        this.workers = [];
    }
}

export const Watcher = new WatcherClass();
