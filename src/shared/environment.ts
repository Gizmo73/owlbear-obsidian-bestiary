// Where a creature lives, as a statblock or a note's frontmatter has it.

import { isBlank } from "./creature";

/** A list, a comma separated text or one value, as separate texts. Unquoted [[links]] are lists to YAML. */
export const environments = (value: unknown): string[] =>
  (Array.isArray(value) ? value.flat(3) : [value])
    .flatMap((v) => (isBlank(v) || typeof v === "object" ? [] : String(v).split(",")))
    .map((v) => v.trim())
    .filter(Boolean);
