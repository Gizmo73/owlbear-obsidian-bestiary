// Named characters: left out of random encounters. By `npc: true` in the statblock, or the note's folder.

import { hasRealName } from "./creature";

type Fields = Record<string, unknown>;

export const folderNames = (text: string) => text.split(",").map((f) => f.trim().toLowerCase()).filter(Boolean);

/** `npc: false` brings a creature in one of the folders back. */
export function isNpc(creature: Fields, path: string, folders: string[]): boolean {
  if (creature.npc !== undefined && creature.npc !== null && creature.npc !== "") return /^(true|yes)$/i.test(String(creature.npc));
  return path.toLowerCase().split("/").slice(0, -1).some((folder) => folders.includes(folder));
}

/** The statblock with `npc: true` under its name. null if it isn't one of `names` or says so already, `false` if it can't be added. */
export function markNpc(source: string, names: Set<string>, parse: (source: string) => unknown): string | null | false {
  const read = (text: string): Fields | null => {
    try {
      return (parse(text) as Fields) ?? null;
    } catch {
      return null;
    }
  };
  const lines = source.split(/\r?\n/);
  const at = lines.findIndex((l) => /^name\s*:/.test(l));
  const before = read(source);
  if (!before) return at >= 0 && names.has(nameKey(lines[at].replace(/^name\s*:/, ""))) ? false : null;
  if (!hasRealName(before) || !names.has(nameKey(before.name)) || "npc" in before) return null;
  if (at < 0) return false;
  const all = source.split("\n");
  const text = [...all.slice(0, at + 1), `npc: true${all[at].endsWith("\r") ? "\r" : ""}`, ...all.slice(at + 1)].join("\n");
  const { npc, ...rest } = read(text) ?? {};
  return npc === true && JSON.stringify(rest) === JSON.stringify(before) ? text : false;
}

/** A name as it is in a list of them, whatever the capitals and quotes around it. */
export const nameKey = (name: unknown) => String(name).trim().replace(/^[-*]\s+/, "").replace(/^(["'])(.*)\1$/, "$2").trim().toLowerCase();
