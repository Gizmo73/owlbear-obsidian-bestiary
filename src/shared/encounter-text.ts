// Changing an `encounter` block's text: only the lines that have to change do, so overrides, flags,
// comments and the rest stay as they were written.

import { mergeCreatures, parseCreature, parseEncounterBlock, type CreatureSpec } from "./encounter";
import type { Attendance } from "./levels";

type Parse = (source: string) => unknown;

/** A creature in the block. `line`: which of the block's lines it's on; a new one has none. */
export interface Pick {
  name: string;
  count: number;
  line?: number;
  /** As its line has it, with overrides. */
  spec?: CreatureSpec;
}

const BY_HAND = "This block's creatures are written in a way that can only be changed by hand.";
const HEAD = /^creatures\s*:\s*(\[\s*\]|null|~)?\s*(#.*)?$/;
const ITEM = /^\s*-\s+\S/;

/** Where the list is: its heading, and the lines with a creature. Throws if it isn't one line for each. */
function creatureLines(source: string, parse: Parse) {
  const lines = source.split("\n");
  const head = lines.findIndex((l) => HEAD.test(l));
  const items: { line: number; spec: CreatureSpec }[] = [];
  if (head < 0) {
    if (lines.some((l) => /^creatures\s*:/.test(l))) throw new Error(BY_HAND);
    return { lines, head, items };
  }
  for (let i = head + 1; i < lines.length; i++) {
    const text = lines[i];
    if (!text.trim() || /^\s*#/.test(text)) continue;
    if (!ITEM.test(text)) {
      if (/^\S/.test(text)) break; // the next field
      throw new Error(BY_HAND);
    }
    const one = parse(text.trim());
    const spec = Array.isArray(one) ? parseCreature(one[0]) : null;
    if (spec) items.push({ line: i, spec });
  }
  return { lines, head, items };
}

export function readPicks(source: string, parse: Parse): Pick[] {
  return creatureLines(source, parse).items.map(({ line, spec }) => ({ name: spec.name, count: spec.count, line, spec }));
}

/** Text YAML could read as something else goes in quotes. */
const plain = (text: string) => /^[\p{L}\d][^,:#[\]{}]*$/u.test(text) && !/^(true|false|null|yes|no|on|off|[\d.]+)$/i.test(text);
/** (A comma in a line starts the overrides, so a name with one is a list of its own.) */
const written = (name: string) => (plain(name) ? name : `[${JSON.stringify(name)}]`);

/** The block with these creatures and nothing else changed. `who`: is there, if not everyone. */
export function writeEncounter(source: string, picks: Pick[], who: Attendance, parse: Parse): string {
  const { lines, head, items } = creatureLines(source, parse);
  const out: (string | null)[] = [...lines];
  for (const { line, spec } of items) {
    const pick = picks.find((p) => p.line === line);
    if (!pick) out[line] = null;
    else if (pick.count !== spec.count) out[line] = lines[line].replace(/^(\s*-\s+["']?)(\d\w*\s*:\s*)?/, `$1${pick.count}: `);
  }
  const indent = /^\s*/.exec(items.length ? lines[items[0].line] : "  ")![0];
  const added = picks.filter((p) => p.line === undefined).map((p) => `${indent}- ${p.count}: ${written(p.name)}`);
  const last = items.at(-1)?.line ?? head;
  if (head < 0) {
    while (out.length && !out.at(-1)?.trim()) out.pop();
    out.push("creatures:", ...added);
  } else {
    if (added.length && !items.length) out[head] = "creatures:";
    out.splice(last + 1, 0, ...added);
  }
  const name = (n: string) => (plain(n) ? n : JSON.stringify(n));
  setLine(out, "present", who.present === undefined ? null : String(who.present));
  setLine(out, "absent", who.absent?.length ? `[${who.absent.map(name).join(", ")}]` : null);

  const text = out.filter((l) => l !== null).join("\n");
  if (JSON.stringify(parseEncounterBlock(parse(text)).absent ?? []) !== JSON.stringify(who.absent ?? [])) throw new Error("Who's absent can only be changed by hand in this block.");
  const wanted = mergeCreatures(picks.map((p) => ({ ...(p.spec ?? { name: p.name }), count: p.count })));
  if (JSON.stringify(sorted(parseEncounterBlock(parse(text)).creatures)) !== JSON.stringify(sorted(wanted))) throw new Error(BY_HAND);
  return text;
}
/** A field of its own line above the creatures; null removes it, with a list below it. */
function setLine(out: (string | null)[], field: string, value: string | null) {
  const at = out.findIndex((l) => l?.startsWith(field) && /^\s*:/.test(l.slice(field.length)));
  const line = value === null ? null : `${field}: ${value}`;
  if (at < 0) {
    if (line) out.splice(out.findIndex((l) => /^creatures\s*:/.test(l ?? "")), 0, line);
    return;
  }
  out[at] = line;
  for (let i = at + 1; i < out.length && /^\s*-\s/.test(out[i] ?? ""); i++) out[i] = null;
}
const sorted = (creatures: CreatureSpec[]) => creatures.map((c) => JSON.stringify([c.name, c.count, c.hp, c.ac, c.mod, !!c.hidden, !!c.ally])).sort();

/** With this name; without one if it's empty. */
export function renameEncounter(source: string, name: string): string {
  const line = name ? `name: ${plain(name) ? name : JSON.stringify(name)}` : "";
  if (/^name\s*:/m.test(source)) return name ? source.replace(/^name\s*:.*$/m, () => line) : source.replace(/^name\s*:.*(\n|$)/m, "");
  return name ? `${line}\n${source}` : source;
}

// ------------------------------------------------------------ the block in its note

const OPEN = /^((?:\s*>\s?)*\s*)```encounter\b/;
const CLOSE = /^(?:\s*>\s?)*\s*```\s*$/;

type Near = { from: number; to: number } | null;

/**
 * The block's lines in the note. `near` are the lines it's within, if that's known. Throws if the block isn't
 * there any more as `source` has it, or it can't be told which it is.
 */
function findBlock(note: string, source: string, near: Near) {
  // Lines keep their own ending: a note can have both kinds.
  const all = note.split("\n");
  const lines = all.map((l) => l.replace(/\r$/, ""));
  const found: { from: number; to: number; prefix: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const open = OPEN.exec(lines[i]);
    if (!open) continue;
    const to = lines.findIndex((l, n) => n > i && CLOSE.test(l));
    if (to < 0) break;
    const prefix = open[1];
    const body = lines.slice(i + 1, to).map((l) => (l.startsWith(prefix) ? l.slice(prefix.length) : l.replace(/^(?:\s*>\s?)*/, "")));
    if (body.join("\n").trimEnd() === source.trimEnd()) found.push({ from: i, to, prefix });
    i = to;
  }
  const inside = near ? found.filter((f) => f.from >= near.from && f.from <= near.to) : found;
  const block = inside.find((f) => f.from === near?.from) ?? (inside.length === 1 ? inside[0] : found.length === 1 ? found[0] : undefined);
  if (!block) throw new Error(found.length ? "There are several blocks just like this one. Give it a name first." : "The block has changed in the meantime. Open it again.");
  return { all, ...block };
}

/** A note without one of its blocks. */
export function removeBlock(note: string, source: string, near: Near): string {
  const { all, from, to } = findBlock(note, source, near);
  return [...all.slice(0, from), ...all.slice(to + 1)].join("\n");
}

/** A note with one of its blocks replaced (null: left as it is), and another put below it. */
export function replaceBlock(note: string, source: string, near: Near, change: string | null, below?: string): string {
  const { all, from, to, prefix } = findBlock(note, source, near);
  const end = all[from].endsWith("\r") ? "\r" : "";
  const quoted = (text: string) => text.trimEnd().split("\n").map((l) => (prefix + l).trimEnd() + end);
  const more = below === undefined ? [] : quoted(`\n\`\`\`encounter\n${below.trimEnd()}\n\`\`\``);
  const last = to === all.length - 1 && more.length ? all[to] + end : all[to];
  if (to === all.length - 1 && more.length) more.push(more.pop()!.replace(/\r$/, ""));
  return [...all.slice(0, from + 1), ...(change === null ? all.slice(from + 1, to) : quoted(change)), last, ...more, ...all.slice(to + 1)].join("\n");
}
