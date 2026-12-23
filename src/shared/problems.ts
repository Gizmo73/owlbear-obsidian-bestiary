// Finds what's wrong with a statblock's YAML, in words that help to fix it.

import { LineCounter, parseDocument } from "yaml";
import { escapeLineBreaks, sourceLine, unclosedQuote } from "./linebreaks";

export interface Problem {
  /** Line in the code block, from 1; null if it isn't about one line. */
  line: number | null;
  /** That line, as written. */
  text: string;
  message: string;
}

const REASONS: [RegExp, string][] = [
  [/^TAB_AS_INDENT/, "This line is indented with a tab. Use spaces instead."],
  [/^DUPLICATE_KEY/, "This field is in the statblock twice. Remove one of them."],
  [/^BLOCK_AS_IMPLICIT_KEY|Nested mappings/, "There's a second colon in this text. Put the whole text in quotes."],
  [/^MULTILINE_IMPLICIT_KEY|Implicit (map )?keys?/, "This isn't a field with a value. A colon after the field's name may be missing."],
  [/^BAD_INDENT|same column|indent/i, "The spaces at the start of this line don't match the lines around it."],
  [/^MISSING_CHAR.*(\]|\}|flow)/i, "A bracket here is never closed."],
  [/^MISSING_CHAR/, "Something is missing here: a space after a colon, a comma, or a quote."],
  [/^BAD_ALIAS|^BAD_SCALAR_START|Aliases|reserved/i, "Text that starts with a symbol like *, &, @, % or ! has to be in quotes."],
  [/^BAD_DQ_ESCAPE|escape/i, "A backslash in double quotes has a special meaning. Write it twice (\\\\), or leave it out."],
  [/^UNEXPECTED_TOKEN|Unexpected/, "There's text here that doesn't belong. A quote may be missing, or there may be one too many; a quote inside quoted text is written as \\\"."],
];

/**
 * @param prepare Changes made to the text before parsing (links); it must keep the number of lines.
 * @returns null if the YAML is fine.
 */
export function findProblem(source: string, prepare: (s: string) => string = (s) => s): Problem | null {
  const lines = source.split(/\r?\n/);
  const at = (line: number, message: string): Problem => ({ line: line + 1, text: lines[line] ?? "", message });

  const open = unclosedQuote(source);
  if (open !== null) return at(open, "The quote opened on this line is never closed.");

  const counter = new LineCounter();
  const doc = parseDocument(prepare(escapeLineBreaks(source)), { lineCounter: counter });
  const [error] = doc.errors;
  if (error) {
    const line = sourceLine(source, counter.linePos(error.pos[0]).line - 1);
    const found = `${error.code} ${error.message}`;
    return at(line, REASONS.find(([pattern]) => pattern.test(found))?.[1] ?? error.message.split("\n")[0]);
  }
  const value: unknown = doc.toJS();
  if (value !== null && (typeof value !== "object" || Array.isArray(value))) {
    return at(Math.max(0, lines.findIndex((l) => l.trim())), "A statblock is a list of fields, each with a colon and a value, such as: name: Goblin");
  }
  return null;
}
