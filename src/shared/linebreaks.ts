// Line breaks inside quoted text in statblock code blocks. YAML turns a real line break in quotes into
// a space; here it's a line break, so text can be written with Shift+Enter instead of "\n".

interface Quoted {
  /** Position of the opening quote, and just past the closing one (-1 if it isn't closed). */
  start: number;
  end: number;
  quote: '"' | "'";
}

/** The quoted values and keys in YAML text. Quotes inside unquoted text, comments and | or > blocks don't count. */
function quotedText(source: string): Quoted[] {
  const found: Quoted[] = [];
  let valueStart = true; // a quote here opens quoted text
  let depth = 0; // inside [ ] or { }
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\n") {
      valueStart = true;
    } else if (c === " " || c === "\t" || c === "\r") {
      continue;
    } else if (c === "#" && /^$|\s/.test(source[i - 1] ?? "")) {
      i = lineEnd(source, i) - 1;
    } else if (valueStart && (c === '"' || c === "'")) {
      const end = closingQuote(source, i);
      found.push({ start: i, end, quote: c });
      if (end < 0) break;
      i = end - 1;
      valueStart = false;
    } else if (valueStart && depth === 0 && (c === "|" || c === ">") && /^[|>][-+\d]*[ \t]*(#.*)?\r?$/.test(source.slice(i, lineEnd(source, i)))) {
      i = blockEnd(source, i) - 1;
    } else if ((valueStart || depth > 0) && (c === "[" || c === "{")) {
      depth++;
      valueStart = true;
    } else if (depth > 0 && (c === "]" || c === "}")) {
      depth--;
      valueStart = false;
    } else if (depth > 0 && c === ",") {
      valueStart = true;
    } else if ((c === ":" || (valueStart && (c === "-" || c === "?"))) && /\s/.test(source[i + 1] ?? "\n")) {
      valueStart = true;
    } else {
      valueStart = false;
    }
  }
  return found;
}

const lineEnd = (source: string, from: number) => {
  const at = source.indexOf("\n", from);
  return at < 0 ? source.length : at;
};
const indentAt = (source: string, pos: number) => /^[ \t]*/.exec(source.slice(source.lastIndexOf("\n", pos - 1) + 1))![0];

function closingQuote(source: string, start: number): number {
  const quote = source[start];
  for (let i = start + 1; i < source.length; i++) {
    if (quote === '"' && source[i] === "\\") i++;
    else if (source[i] === quote) {
      if (quote === "'" && source[i + 1] === "'") i++;
      else return i + 1;
    }
  }
  return -1;
}

/** Where a | or > block that starts at `pos` ends: the line break before the first line that isn't deeper than its key. */
function blockEnd(source: string, pos: number): number {
  const indent = indentAt(source, pos).length;
  let at = lineEnd(source, pos);
  while (at < source.length) {
    const next = lineEnd(source, at + 1);
    const line = source.slice(at + 1, next);
    if (line.trim() && /^\s*/.exec(line)![0].length <= indent) break;
    at = next;
  }
  return at;
}

const replaceQuoted = (source: string, replace: (text: string, q: Quoted) => string): string => {
  let out = "";
  let from = 0;
  for (const q of quotedText(source)) {
    if (q.end < 0) break;
    out += source.slice(from, q.start) + replace(source.slice(q.start + 1, q.end - 1), q);
    from = q.end;
  }
  return out + source.slice(from);
};

/**
 * The same YAML with line breaks inside quotes written as "\n", ready to parse. The indentation of the
 * lines after a break is dropped. Unclosed quotes are left for the YAML parser to report.
 */
export function escapeLineBreaks(source: string): string {
  if (!/["']/.test(source)) return source;
  return replaceQuoted(source, (text, { quote }) => {
    if (!text.includes("\n")) return quote + text + quote;
    const double = quote === '"' ? text : text.replace(/''/g, "'").replace(/[\\"]/g, "\\$&");
    // An escaped line break ("\" at the end of a line) joins the lines, as in YAML.
    return `"${double.replace(/(\\[^\r\n])|(\\?)\r?\n[ \t]*/g, (_all, escape?: string, joined?: string) => escape ?? (joined ? "" : "\\n"))}"`;
  });
}

/** The line of `source` that a line of `escapeLineBreaks(source)` came from (both from 0). */
export function sourceLine(source: string, line: number): number {
  const joined = quotedText(source).filter((q) => q.end > 0);
  let from = 0;
  let escaped = 0;
  for (let i = source.indexOf("\n"); i >= 0 && escaped < line; i = source.indexOf("\n", i + 1)) {
    from++;
    if (!joined.some((q) => q.start < i && i < q.end)) escaped++;
    else if (escaped === line) break;
  }
  return from;
}

/** The line (from 0) with a quote that's never closed, or null. */
export function unclosedQuote(source: string): number | null {
  const last = quotedText(source).at(-1);
  return last?.end === -1 ? source.slice(0, last.start).split("\n").length - 1 : null;
}

/** Is the end of this text inside quotes that haven't been closed yet? */
export const endsInQuotes = (source: string) => unclosedQuote(source) !== null;

/**
 * What's in each `statblock` code block of a note, also in callouts. Not those shown as text inside
 * another code block, or without an end.
 */
export function findStatblocks(note: string): string[] {
  const found: string[] = [];
  const lines = note.split(/\r?\n/);
  const QUOTE = /^(?:[ \t]*>[ ]?)*/;
  const depth = (quote: string) => quote.split(">").length - 1;
  for (let i = 0; i < lines.length; i++) {
    const quote = QUOTE.exec(lines[i])![0];
    const open = /^([ \t]*)(`{3,}|~{3,})[ \t]*([^\s`]*)[^`]*$/.exec(lines[i].slice(quote.length));
    if (!open) continue;
    const [, indent, fence, language] = open;
    const levels = depth(quote);
    const body: string[] = [];
    let closed = false;
    while (++i < lines.length) {
      // Only as many ">" as the block started with: any more are in its text.
      const own = new RegExp(`^(?:[ \\t]*>[ ]?){${levels}}`).exec(lines[i]);
      if (!own) {
        i--; // the callout ended, and the block with it
        break;
      }
      const line = lines[i].slice(own[0].length);
      const end = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1];
      if (end?.startsWith(fence)) {
        closed = true;
        break;
      }
      body.push(line.startsWith(indent) ? line.slice(indent.length) : line);
    }
    if (closed && language === "statblock") found.push(body.join("\n"));
  }
  return found;
}

/**
 * Templates leave the word `statblock` off the code block until there's a creature in it. Add it to the
 * first plain block with a creature's fields; null if there is none, or the note has a statblock already.
 */
export function markStatblock(note: string): string | null {
  const lines = note.split("\n");
  let plain = -1;
  for (let i = 0; i < lines.length; i++) {
    const open = /^(`{3,})\s*(.*?)\s*$/.exec(lines[i]);
    if (!open) continue;
    const [, fence, language] = open;
    const start = i;
    do i++;
    while (i < lines.length && !(/^`{3,}\s*$/.test(lines[i]) && lines[i].trim().length >= fence.length));
    if (fence.length > 3) continue;
    if (language === "statblock") return null;
    const has = (field: RegExp) => lines.slice(start + 1, i).some((line) => field.test(line));
    if (!language && plain < 0 && i < lines.length && has(/^name:/) && has(/^(stats|cr|ac|hp):/)) plain = start;
  }
  if (plain < 0) return null;
  lines[plain] = lines[plain].replace("```", "```statblock");
  return lines.join("\n");
}
