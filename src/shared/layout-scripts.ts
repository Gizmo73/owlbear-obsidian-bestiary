// The scripts in a layout, for the layout editor: finding them, and running them while they're being typed.

import { javascriptLanguage } from "@codemirror/lang-javascript";
import { blockName, places, type Block } from "./layout-tree";

const LOOPS = new Set(["ForStatement", "WhileStatement", "DoStatement"]);
const LIMIT = 1_000_000;

/**
 * The script with a stop on its loops: a half-typed `for (let i = 0; i < 5;)` never ends, which would
 * freeze Obsidian. Lines keep their numbers. One without loops stays as it is.
 */
export function guardLoops(code: string): string {
  if (!/\b(for|while|do)\b/.test(code)) return code;
  const inserts: [number, string][] = [];
  javascriptLanguage.parser.parse(code).iterate({
    enter: ({ node, name }) => {
      if (!LOOPS.has(name)) return;
      // `do body while (...)`, or the body comes last.
      const body = name === "DoStatement" ? node.firstChild?.nextSibling : node.lastChild;
      if (!body || body.type.isError) return;
      inserts.push([body.from, `{if (++loops_ > ${LIMIT}) throw new Error("a loop in it never ends"); `], [body.to, "}"]);
    },
  });
  if (!inserts.length) return code;
  let out = code;
  // From the end, so places stay right. Loops in loops can end at the same place; any order will do there.
  for (const [at, text] of inserts.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + text + out.slice(at);
  return `let loops_ = 0; ${out}`;
}

/** The line where a script stops making sense, from 1; null if it can't be told. */
export function mistakeLine(code: string): number | null {
  let at: number | null = null;
  javascriptLanguage.parser.parse(code).iterate({
    enter: ({ type, from }) => {
      if (type.isError) at ??= from;
    },
  });
  if (at === null) return null;
  // What's missing at the start of a line was missing at the end of the one before.
  return code.slice(0, at).trimEnd().split("\n").length;
}

const KEYS = ["callback", "diceCallback", "code", "modifier"] as const;

/** Every script in these blocks, with a way to change it. */
export function* scripts(blocks: Block[]): Generator<{ block: Block; code: string; set(code: string): void }> {
  for (const { block } of places(blocks)) {
    for (const key of KEYS) {
      const code = block[key];
      if (typeof code === "string" && code.trim()) yield { block, code, set: (v) => (block[key] = v) };
    }
    for (const c of block.conditions ?? []) if (c.condition?.trim()) yield { block, code: c.condition, set: (v) => (c.condition = v) };
  }
}

/** A script that isn't JavaScript: what's wrong with it, else null. Doesn't run it. */
export function mistake(code: string): string | null {
  try {
    new Function(code);
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/** Names of the elements that have a script with a mistake in it. */
export const mistaken = (blocks: Block[]): string[] => [...new Set([...scripts(blocks)].filter(({ code }) => mistake(code)).map(({ block }) => blockName(block)))];

/** Would putting layout `inner` in `outer` have it draw itself, over and over? */
export function wouldRepeat(outer: string, inner: string, layouts: { id: string; blocks: Block[] }[]): boolean {
  const seen = new Set<string>();
  const reaches = (id: string): boolean => {
    if (id === outer) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    const blocks = layouts.find((l) => l.id === id)?.blocks ?? [];
    return [...places(blocks)].some(({ block }) => block.type === "layout" && typeof block.layout === "string" && reaches(block.layout));
  };
  return reaches(inner);
}
