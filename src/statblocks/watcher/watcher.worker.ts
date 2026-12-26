import type { Monster } from "index";
import type { FrontMatterInfo } from "obsidian";
import { transformTraits } from "src/util/util";
import YAML from "yaml";
import { LinkStringifier } from "src/parser/stringifier";
import { hasRealName, isBlank } from "../../shared/creature";
import { escapeLineBreaks, findStatblocks } from "../../shared/linebreaks";

interface FileDetails {
    path: string;
    basename: string;
    mtime: number;
}

interface IWorkerData {
    debug: boolean;
    queue: string[];
    /** Without data if the note has nothing to read. */
    file?: {
        /** "unmarked": a note without the property, that has statblocks in it. */
        statblock: "frontmatter" | "inline" | "unmarked";
        content: string;
        info: FrontMatterInfo;
        file: FileDetails;
    };
    get: string;
    update: {
        /** Every creature in the note. */
        monsters: Monster[];
        path: string;
        marked: boolean;
        /** Some of it couldn't be read, such as while it's being typed. */
        partial: boolean;
    };
    save: void;
    /** This note has no creature (any more). */
    none: string;
}

interface WorkerMessage<T extends keyof IWorkerData> {
    type: T;
    data?: IWorkerData[T];
}

export type DebugMessage = WorkerMessage<"debug">;
export type QueueMessage = WorkerMessage<"queue">;
export type FileCacheMessage = WorkerMessage<"file">;
export type GetFileCacheMessage = WorkerMessage<"get">;
export type UpdateEventMessage = WorkerMessage<"update">;
export type NoneMessage = WorkerMessage<"none">;
export type SaveMessage = WorkerMessage<"save">;

const ctx: Worker = self as any;

class Parser {
    queue: string[] = [];
    parsing: boolean = false;
    debug: boolean;

    /** Waits for the note that was asked for; the plugin answers one at a time. */
    #received: ((message: FileCacheMessage) => void) | null = null;

    constructor() {
        ctx.addEventListener(
            "message",
            ({
                data: message
            }: MessageEvent<QueueMessage | DebugMessage | FileCacheMessage>) => {
                switch (message.type) {
                    case "queue":
                        this.add(...message.data);
                        break;
                    case "debug":
                        this.debug = message.data;
                        break;
                    case "file":
                        this.#received?.(message);
                        break;
                }
            }
        );
    }
    log(message: string) {
        if (this.debug) console.debug(`Fantasy Statblocks: ${message}`);
    }
    add(...paths: string[]) {
        this.log(`Adding ${paths.length} paths to queue`);
        this.queue.push(...paths);
        if (!this.parsing) this.parse();
    }
    /** Each statblock in the note is a creature of its own. */
    processContent(content: string, file: FileDetails, marked: boolean) {
        const monsters: Monster[] = [];
        let partial = false;
        for (const source of findStatblocks(content)) {
            try {
                const monster: Monster = {
                    ...YAML.parse(
                        LinkStringifier.transformSource(escapeLineBreaks(source))
                    ),
                    mtime: file.mtime
                };
                // A template with its placeholder name isn't a creature yet.
                if (!hasRealName(monster)) continue;
                // One that shows a creature from elsewhere, such as in a session's note, doesn't define it.
                if (!marked && !(isBlank(monster.monster) && isBlank(monster.creature)))
                    continue;
                monster.name = String(monster.name).trim();
                monsters.push(this.prepare(monster, file));
            } catch (e) {
                partial = true;
                console.error(
                    `There was an error parsing a Statblock in ${file.path}: \n\n${e.message}`
                );
            }
        }
        if (monsters.length || partial) {
            this.send(monsters, file, marked, partial);
        } else {
            ctx.postMessage<NoneMessage>({ type: "none", data: file.path });
        }
    }
    async parse() {
        this.parsing = true;
        while (this.queue.length) {
            const path = this.queue.shift();
            this.log(
                `Parsing ${path} for statblocks (${this.queue.length} to go)`
            );
            const event = await this.getFileData(path);

            if (!path.endsWith(".md")) {
                continue;
            }
            if (!event.data) continue;

            const { file, statblock } = event.data;

            try {
                if (statblock !== "frontmatter") {
                    this.processContent(
                        event.data.content,
                        file,
                        statblock === "inline"
                    );
                } else {
                    this.parseFrontmatter(event.data.info, file);
                }
            } catch (e) {
                console.error(
                    `There was an error parsing the Statblock in ${path}: \n\n${e.message}`
                );
            }
        }
        this.parsing = false;
        ctx.postMessage<SaveMessage>({ type: "save" });
    }

    getFileData(path: string): Promise<FileCacheMessage> {
        return new Promise((resolve) => {
            this.#received = resolve;
            ctx.postMessage<GetFileCacheMessage>({ data: path, type: "get" });
        });
    }
    parseFrontmatter(info: FrontMatterInfo, file: FileDetails) {
        if (!info.exists) return;

        const monster: Monster = {
            ...YAML.parse(LinkStringifier.transformSource(info.frontmatter)),
            mtime: file.mtime
        };

        if (monster.traits) {
            monster.traits = transformTraits([], monster.traits);
        }
        this.send([this.prepare(monster, file)], file, true, false);
    }

    private send(
        monsters: Monster[],
        file: FileDetails,
        marked: boolean,
        partial: boolean
    ) {
        this.log(`${file.path} has ${JSON.stringify(monsters)}`);
        ctx.postMessage<UpdateEventMessage>({
            type: "update",
            data: { monsters, path: file.path, marked, partial }
        });
    }

    private prepare(monster: Monster, file: FileDetails): Monster {
        for (const field of [
            "actions",
            "bonus_actions",
            "reactions",
            "legendary_actions"
        ] as const) {
            if (monster[field])
                monster[field] = transformTraits([], monster[field]);
        }
        const link = monster["statblock-link"];
        if (link?.startsWith("#")) {
            monster["statblock-link"] =
                `[${monster.name}](${file.path}${link})`;
        }

        return monster;
    }
}
new Parser();
