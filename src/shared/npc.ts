// Named characters: left out of random encounters. By `npc: true` in the statblock, or the note's tags.

import { hasTag } from "./tags";

type Fields = Record<string, unknown>;

/** `npc: false` brings back a creature with one of these tags. */
export function isNpc(creature: Fields, tags: unknown, npcTags: string): boolean {
  if (creature.npc !== undefined && creature.npc !== null && creature.npc !== "") return /^(true|yes)$/i.test(String(creature.npc));
  return hasTag(tags, npcTags);
}
