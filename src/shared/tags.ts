// A note's `tags` property.

const names = (tags: unknown) =>
  [tags].flat().flatMap((t) => (typeof t === "string" ? t.split(/[\s,]+/) : [])).map((t) => t.replace(/^#/, "").toLowerCase()).filter(Boolean);

/** Has one of the wanted tags, or one below it ("Character/Old"). Either can be a list or text, with or without "#". */
export function hasTag(tags: unknown, wanted: unknown): boolean {
  const own = names(tags);
  return names(wanted).some((w) => own.some((t) => t === w || t.startsWith(`${w}/`)));
}
