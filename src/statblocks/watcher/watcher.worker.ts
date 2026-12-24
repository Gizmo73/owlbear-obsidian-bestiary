import type { Monster } from "index";
import type { CachedMetadata, FrontMatterInfo } from "obsidian";
import { transformTraits } from "src/util/util";
import YAML from "yaml";
import { LinkStringifier } from "src/parser/stringifier";
import { hasRealName } from "../../shared/creature";
import { escapeLineBreaks } from "../../shared/linebreaks";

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
        statblock: "frontmatter" | "inline";
        content: string;
        info: FrontMatterInfo;
        file: FileDetails;
    };
    get: string;
    update: {
        monster: Monster;
        path: string;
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
    processContent(content: string, file: FileDetails) {
        const statBlock = this.findFirstStatBlock(content);
        if (statBlock) {
            const monster: Monster = {
                ...YAML.parse(
                    LinkStringifier.transformSource(escapeLineBreaks(statBlock))
                ),
                mtime: file.mtime
            };
            this.log(`${file.path} has ${JSON.stringify(monster)}`);
            // A template with its placeholder name isn't a creature yet.
            if (hasRealName(monster)) {
                this.processMonster(monster, file);
                return;
            }
        }
        ctx.postMessage<NoneMessage>({ type: "none", data: file.path });
    }

    findFirstStatBlock(content: string): string | undefined {
        return content.match(
            /^```[^\S\r\n]*statblock\s?\n([\s\S]+?)^```/m
        )?.[1];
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
                if (statblock === "inline") {
                    this.processContent(event.data.content, file);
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
        this.processMonster(monster, file);
    }

    private processMonster(monster: Monster, file: FileDetails) {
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

        this.log(`Adding ${monster.name} to bestiary from ${file.basename}`);

        ctx.postMessage<UpdateEventMessage>({
            type: "update",
            data: { monster, path: file.path }
        });
    }
}
new Parser();
