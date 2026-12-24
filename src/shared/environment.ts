// Moves the environment a creature's note has in its frontmatter into its statblock.

import { hasRealName, isBlank } from "./creature";

type Fields = Record<string, unknown>;

/** A list, a comma separated text or one value, as separate texts. Unquoted [[links]] are lists to YAML. */
export const environments = (value: unknown): string[] =>
  (Array.isArray(value) ? value.flat(3) : [value])
    .flatMap((v) => (isBlank(v) || typeof v === "object" ? [] : String(v).split(",")))
    .map((v) => v.trim())
    .filter(Boolean);

const written = (value: string) => (/^[a-z][\w '/-]*$/i.test(value) && !/^(true|false|null|yes|no|on|off|y|n)$/i.test(value) ? value : JSON.stringify(value));

/**
 * The statblock with an environment, under its type or name. null if it doesn't need one (it has its own, or
 * isn't a creature yet), and `false` if it can't be added without changing anything else.
 */
export function addEnvironment(source: string, values: string[], parse: (source: string) => unknown): string | null | false {
  const read = (text: string): Fields | null => {
    try {
      return (parse(text) as Fields) ?? null;
    } catch {
      return null;
    }
  };
  if (!values.length) return null;
  const before = read(source);
  if (!before) return false;
  if (!hasRealName(before) || environments(before.environment).length) return null;

  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const field = values.length === 1 ? `environment: ${written(values[0])}` : ["environment:", ...values.map((v) => `  - ${written(v)}`)].join(eol);
  const { environment: _, ...rest } = before;
  const unchanged = JSON.stringify(rest);
  const lines = source.split(/\r?\n/);
  const at = (key: string) => lines.findIndex((l) => l.startsWith(`${key}:`));
  const own = at("environment");
  for (const place of own >= 0 ? [own] : [at("type") + 1, at("name") + 1]) {
    if (own < 0 && !place) continue;
    const text = [...lines.slice(0, place), field, ...lines.slice(own < 0 ? place : place + 1)].join(eol);
    const after = read(text);
    if (!after) continue;
    const { environment, ...others } = after;
    if (JSON.stringify(others) === unchanged && environments(environment).length === values.length) return text;
  }
  return false;
}
