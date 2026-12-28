// The panel's shared state, held in one object so every module can read and change it.
// Call `render()` after changing something the user should see.

import { type Item } from "@owlbear-rodeo/sdk";
import { type EncountersPayload, type PartiesPayload, type Party, type TokenArt } from "../../shared/protocol";
import { type Combatant, EMPTY_THEATRE, type TheatreState, theatreTokens } from "../../shared/theatre";
import { buildEntries, type CombatState, EMPTY_COMBAT, type Entry, type PublicOrder } from "../../shared/turns";
import { type BridgeStatus, combatTokens, getUnticked, loadEncounters, loadParties } from "../common";

export const root = document.getElementById("app")!;

export const ui = {
  role: "PLAYER" as "GM" | "PLAYER",
  status: null as BridgeStatus | null,
  parties: loadParties() as PartiesPayload | null,
  partyError: "",
  state: { ...EMPTY_COMBAT } as CombatState,
  sceneState: { ...EMPTY_COMBAT } as CombatState,
  /** The map's combat state has been read. Until then `state` is a blank placeholder and must never be written back. */
  sceneLoaded: false,
  theatre: { ...EMPTY_THEATRE } as TheatreState,
  theatreOrder: null as (PublicOrder & { active?: boolean }) | null,
  /** Row whose extra options (players' name, acts twice) are open. */
  openMore: null as string | null,
  confirmClear: false,
  confirmBin: null as string | null,
  /** Entry whose bring-back choice (full HP or keep HP) is open. */
  confirmRevive: null as string | null,
  items: [] as Item[],
  order: null as PublicOrder | null,
  formOpen: null as { editing: string | null } | null,
  formDraft: null as { name: string; checked: string[]; extra: string } | null,
  savingParty: null as { name: string; members: string[] } | null,
  confirmEnd: false,
  lastPartyApplied: false,
  editingHp: null as string | null,
  partyNotice: "",
  inserting: false,
  transferring: false,
  confirmTransfer: false,
  encounters: loadEncounters() as EncountersPayload | null,
  encounterId: null as string | null,
  encounterNotice: "",
  insertingEncounter: false,
  /** Token images chosen in this panel, over the vault's. null: cleared, so a token on the map doesn't bring it back. */
  chosen: { pc: {}, creature: {} } as Record<"pc" | "creature", Record<string, TokenArt | null>>,
  /** Images picked together that matched nobody, in the list they were picked for. */
  spare: null as { list: string; art: TokenArt[] } | null,
  /** What's typed in the "Add creature" box and its count (kept across redraws). */
  addName: "",
  addCount: "1",
  confirmRemove: false,
  /** What's typed in the "save hidden tokens" name box (kept across redraws). */
  saveName: "",
  /** Name the Save hidden button is armed to overwrite, if any. */
  confirmOverwrite: null as string | null,
  hpError: "",
};

let renderer: () => void = () => undefined;
export const setRenderer = (fn: () => void) => (renderer = fn);
export const render = () => renderer();

export const entries = (): Entry[] => {
  const { monsters, pcs } = ui.theatre.active ? theatreTokens(ui.theatre) : combatTokens(ui.items);
  return buildEntries(monsters, pcs, ui.state);
};

export const combatantOf = (entry: Entry): Combatant | undefined => ui.theatre.combatants.find((c) => c.id === entry.tokens[0]?.id);

export const findParty = (name: string | null): Party | undefined => ui.parties?.parties.find((p) => p.name === name);

/** The party members ticked for Insert party (everyone unless unticked). */
export function selectedMembers(): string[] {
  const out = new Set(ui.state.party ? getUnticked(ui.state.party) : []);
  return ui.state.members.filter((m) => !out.has(m));
}
