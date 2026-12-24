// What a layout's scripts do for the creature shown in the layout editor.

import { withScript } from "#statblocks/editing";
import { isBlank } from "../shared/creature";
import { guardLoops, mistake, mistakeLine } from "../shared/layout-scripts";

/** `ok`: whether it does something for this creature; null if there's nothing to tell yet. */
export interface Outcome {
  ok: boolean | null;
  text: string;
}
type Creature = Record<string, unknown>;

const good = (text: string): Outcome => ({ ok: true, text });
const plain = (text: string): Outcome => ({ ok: null, text });
const bad = (text: string): Outcome => ({ ok: false, text });

/** What went wrong, and on which line if that can be told. */
export function describeError(err: unknown): string {
  const { message, stack } = (err ?? {}) as Error;
  // Scripts are made into functions, which adds two lines before the first.
  const line = Number(/<anonymous>:(\d+):\d+/.exec(stack ?? "")?.[1]) - 2;
  return `${line > 0 ? `Line ${line}: ` : ""}${message ?? String(err)}`;
}

const show = (value: unknown): string => {
  const text = typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
  return text.length > 150 ? `${text.slice(0, 150)}…` : text;
};
const nameOf = (creature: Creature) => (isBlank(creature.name) ? "this creature" : String(creature.name));

/** Run a script if it can be; `use` says what came of it. */
function attempt(code: string, variables: string[], use: (run: (...values: unknown[]) => unknown) => Outcome): Outcome {
  const wrong = mistake(code);
  if (wrong) {
    const line = mistakeLine(code);
    return bad(`Mistake${line ? ` on line ${line}` : ""}: ${wrong}`);
  }
  try {
    return withScript(variables, guardLoops(code), use);
  } catch (err) {
    return bad(describeError(err));
  }
}
const forgotReturn = (code: string) => (/\breturn\b/.test(code) ? "" : ' Did you leave out "return"?');

export function checkCondition(code: string, creature: Creature, plugin: unknown, last: boolean): Outcome {
  // (Only a really empty one counts as "otherwise".)
  if (!code.length) return last ? plain("Empty: shown when nothing above it is.") : bad("Empty, so never shown: only the last one can be.");
  return attempt(code, ["monster", "plugin"], (run) => {
    const value = run(creature, plugin);
    if (value == true) return good(`True for ${nameOf(creature)}.`); // (as the statblock compares it)
    if (value) return bad(`Gives ${show(value)}, but only true counts. Put it in !!( ) if anything but nothing will do.`);
    return plain(`Not true for ${nameOf(creature)}.${value === undefined ? forgotReturn(code) : ""}`);
  });
}

/** A script giving what a line, trait or save shows. */
export function checkCallback(code: string, creature: Creature, type: string, field: string): Outcome {
  if (!code.trim()) return plain("Empty: the field is shown as it is.");
  if (type === "property") {
    return attempt(code, ["monster"], (run) => {
      const value = run(creature);
      return value == null ? plain(`Gives nothing for ${nameOf(creature)}, so the field is shown as it is.${forgotReturn(code)}`) : good(`Gives: ${show(value)}`);
    });
  }
  const list = creature[field];
  const items = Array.isArray(list) ? list.filter((v) => !isBlank(v)) : [];
  return attempt(code, ["monster", "property"], (run) => {
    if (!items.length) return plain(`No mistakes found, but ${nameOf(creature)} has nothing here to try it on.`);
    const values = items.map((item) => run(creature, item));
    const i = values.findIndex((v) => v != null);
    return i < 0 ? plain(`Gives nothing for ${nameOf(creature)}, so they're shown as they are.${forgotReturn(code)}`) : good(`Gives: ${show(values[i])}`);
  });
}

export function checkElement(code: string, creature: Creature, plugin: unknown): Outcome {
  if (!code.trim()) return plain("Empty: nothing is shown.");
  return attempt(code, ["monster", "property"], () => {
    // Drawn with this window, not one of its own.
    const value = new Function("monster", "property", guardLoops(code))(creature, plugin) as unknown;
    return value instanceof HTMLElement ? good(`Works for ${nameOf(creature)}.`) : bad(`Has to return an element to show, but gives ${value === undefined ? "nothing" : show(value)}.${forgotReturn(code)}`);
  });
}

export function checkDice(code: string, creature: Creature, field: string): Outcome {
  if (!code.trim()) return plain("Empty: not used.");
  // Of a list, each one's text goes through it.
  const list = creature[field];
  const first = (Array.isArray(list) ? list : [])[0] as { desc?: unknown } | undefined;
  return attempt(code, ["monster", "property"], (run) => {
    const value = run(creature, first?.desc ?? list);
    if (value == null) return plain(`Gives nothing for ${nameOf(creature)}, so there's no dice roll.${forgotReturn(code)}`);
    const parts = Array.isArray(value) ? (value as unknown[]) : [value];
    return good(`Gives: ${parts.map((p) => (p && typeof p === "object" && "text" in p ? `[roll ${String(p.text)}]` : show(p))).join("")}`);
  });
}

export function checkModifier(code: string, creature: Creature, field: string): Outcome {
  if (!code.trim()) return plain("Empty: the usual (score - 10) / 2.");
  const list = creature[field];
  const stat = (Array.isArray(list) ? list : []).find((v) => typeof v === "number") ?? 10;
  return attempt(code.includes("return") ? code : `return ${code}`, ["stat", "monster"], (run) => {
    const value = run(stat, creature);
    return typeof value === "number" && !isNaN(value) ? good(`${stat} gives ${value < 0 ? "" : "+"}${value}`) : bad(`Has to give a number, but gives ${show(value)} for ${stat}.`);
  });
}

/** Only when the button is pressed: trying it could do anything. */
export function checkButton(code: string): Outcome {
  if (!code.trim()) return plain("Empty: the button runs the command above.");
  return attempt(code, ["monster"], () => plain("No mistakes found. It runs when the button is pressed, not here."));
}

export function checkPattern(pattern: string, example: string): Outcome {
  if (!pattern) return plain("Empty: not used.");
  try {
    const found = new RegExp(pattern).exec(example);
    if (!example.trim()) return plain("Add an example to try it on.");
    return found ? good(`Finds "${found[0]}"`) : bad("Doesn't find anything in the example.");
  } catch (err) {
    return bad((err as Error).message);
  }
}

export function checkDiceRule(code: string, creature: Creature, pattern: string, example: string): Outcome {
  if (!code.trim()) return plain("Empty: not used.");
  return attempt(code, ["original", "matches", "monster"], (run) => {
    let matches: RegExpExecArray | null = null;
    try {
      matches = pattern ? new RegExp(pattern).exec(example) : null;
    } catch {
      // Said at the pattern.
    }
    if (!matches) return plain("No mistakes found, but there's nothing to try it on until the pattern finds something in the example.");
    const value = run(matches[0], matches, creature);
    const roll = (value as { text?: unknown } | null)?.text;
    return roll ? good(`Rolls ${String(roll)}`) : bad(`Has to give { text: "1d20 + 3" }, but gives ${show(value)}.${forgotReturn(code)}`);
  });
}
