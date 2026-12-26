// Unit checks for the shared logic, using real data where the repo has it:
// - creatures saved in Fantasy Statblocks' data.json (test/fixtures)
// - every creature name in the vault's Campaign/Statblocks folder, if the vault is checked out next to this repo
import { build } from "esbuild";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "test", ".tmp");
await mkdir(tmp, { recursive: true });
await build({
  stdin: {
    contents: `export * from "../src/shared/names.ts"; export * from "../src/shared/hp.ts";
export * from "../src/shared/search.ts"; export * from "../src/shared/bestiary.ts"; export * from "../src/shared/turns.ts";
export * from "../src/shared/party.ts"; export * from "../src/shared/encounter.ts"; export * from "../src/shared/tokensize.ts"; export * from "../src/shared/theatre.ts"; export * from "../src/shared/layouts.ts"; export * from "../src/shared/linebreaks.ts"; export * from "../src/shared/environment.ts"; export * from "../src/shared/difficulty.ts"; export * from "../src/shared/encounter-text.ts"; export * from "../src/shared/npc.ts"; export * from "../src/shared/levels.ts"; export * from "../src/shared/suggest.ts"; export * from "../src/shared/proficiency.ts";
export * from "../src/shared/creature.ts"; export * from "../src/shared/bestiary-view.ts"; export * as T from "../src/shared/layout-tree.ts"; export * as Y from "../src/shared/layout-style.ts"; export * from "../src/shared/fields.ts"; export * from "../src/shared/problems.ts"; export * as P from "../src/shared/layout-scripts.ts";`,
    resolveDir: join(root, "test"),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: join(tmp, "unit-harness.cjs"),
  logLevel: "warning",
});
const S = require(join(tmp, "unit-harness.cjs"));

let failures = 0;
const eq = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`}`);
  if (!ok) failures++;
};

// ------------------------------------------------------------ names
eq("suffixes stripped", ["Goblin 2", "Goblin A", "Goblin A1", "Goblin #3", "Goblin (3)"].map(S.stripTokenSuffix), Array(5).fill("Goblin"));
eq("names without suffix untouched", ["Adult Red Dragon", "Ogre", "Kuo-Toa"].map(S.stripTokenSuffix), ["Adult Red Dragon", "Ogre", "Kuo-Toa"]);
eq("loose key", [S.matchKey("Kuo Toa"), S.matchKey("Kuo-Toa"), S.matchKey("Yelena, Hand of the Withering")], ["kuotoa", "kuotoa", "yelenahandofthewithering"]);
eq("label tried before name", S.nameCandidates({ name: "Goblin", label: "Boss 1" }), ["Boss 1", "Boss", "Goblin"]);

// ------------------------------------------------------------ HP
const st = { hp: 10, maxHp: 20 };
eq("parse", ["7", "-7", "+5", "=12", "= -3", "max 30", "m25", "", "abc", "+"].map(S.parseHpInput), [
  { kind: "damage", amount: 7 }, { kind: "damage", amount: 7 }, { kind: "heal", amount: 5 }, { kind: "set", amount: 12 },
  { kind: "set", amount: -3 }, { kind: "max", amount: 30 }, { kind: "max", amount: 25 }, null, null, null,
]);
eq("damage below 0", S.applyHp(st, { kind: "damage", amount: 15 }), { hp: -5, maxHp: 20 });
eq("heal capped at max", S.applyHp(st, { kind: "heal", amount: 50 }), { hp: 20, maxHp: 20 });
eq("heal from negative starts at 0", S.applyHp({ hp: -4, maxHp: 20 }, { kind: "heal", amount: 3 }), { hp: 3, maxHp: 20 });
eq("max keeps damage taken", S.applyHp(st, { kind: "max", amount: 30 }), { hp: 20, maxHp: 30 });
eq("bands", [S.hpBand({ hp: 11, maxHp: 20 }), S.hpBand({ hp: 10, maxHp: 20 }), S.hpBand({ hp: 0, maxHp: 20 })], ["healthy", "bloodied", "down"]);

// ------------------------------------------------------------ index entries
eq("entry from strings", S.toEntry({ name: "Goblin Boss", hp: "21 (6d6)", ac: "17 (chain shirt)", stats: [10, 14, 10, 10, 8, 10], cr: 1 }), {
  name: "Goblin Boss", hp: 21, ac: 17, init: 2, cr: "1", size: 1, maxHp: null,
});
eq("sizes in squares across", ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan", "Large beast", "", undefined, "Colossal"].map(S.sizeSquares), [1, 1, 1, 2, 3, 4, 2, 1, 1, 1]);
eq("max HP: dice at their highest plus CON modifier per die (13d8, CON 14 -> 104 + 26)", [
  S.maxHpFrom("13d8", 110, 14), S.maxHpFrom("2d6", 7, 10), S.maxHpFrom("8d10", 84, 8), S.maxHpFrom("13d8 + 99", 110, 14), S.maxHpFrom("", 10, 14), S.maxHpFrom(undefined, 10, 14),
], [130, 12, 72, 130, null, null]);
eq("without a CON score: the modifier written in the dice, else the one the average HP implies", [
  S.maxHpFrom("8d10 + 40", 84), S.maxHpFrom("4d8 - 4", 14), S.maxHpFrom("2d6", 7), S.maxHpFrom("13d8", 110), S.maxHpFrom("1d6", null),
], [120, 28, 12, 13 * 8 + (110 - Math.floor((13 * 9) / 2)), 6]);
eq("a creature's entry carries size and max HP", S.toEntry({ name: "Ogre", hp: 59, ac: 11, cr: 2, size: "Large", hit_dice: "7d10", stats: [19, 8, 16, 5, 7, 7] }), { name: "Ogre", hp: 59, ac: 11, init: -1, cr: "2", size: 2, maxHp: 70 + 3 * 7 });
const art = (width, scale) => ({ image: { width }, grid: { dpi: 300 }, scale: { x: scale, y: scale } });
eq("fitToSquares: Large scales an unscaled token to 2×2, leaves an already 2×2 one alone, never touches 1-square sizes", [
  S.fitToSquares(art(300, 1), 2).scale, S.fitToSquares(art(300, 2), 2).scale, S.fitToSquares(art(600, 1), 2).scale, S.fitToSquares(art(300, 1), 1).scale, S.fitToSquares(art(300, 1), 3).scale,
], [{ x: 2, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 1 }, { x: 1, y: 1 }, { x: 3, y: 3 }]);
eq("even sizes sit on corners", [1, 2, 3, 4].map(S.sitsOnCorners), [false, true, false, true]);
eq("fractional CR + explicit initiative", S.toEntry({ name: "X", hp: 5, ac: 10, stats: [10, 18], cr: 0.125, initiative: "+7" }).cr + "/" + S.toEntry({ name: "X", stats: [10, 18], initiative: "+7" }).init, "1/8/7");
eq("players skipped", S.toEntry({ name: "Berald", player: true }), null);

const fsData = JSON.parse(await readFile(join(root, "test", "fixtures", "fantasy-statblocks.json"), "utf8"));
const saved = fsData.monsters.map(([, m]) => S.toEntry(m)).filter(Boolean);
eq(`all ${fsData.monsters.length} saved Fantasy Statblocks creatures index with numeric HP/AC`, saved.every((e) => Number.isInteger(e.hp) && Number.isInteger(e.ac)), true);

// ------------------------------------------------------------ turn order
const mon = (id, creature, n, mod, hp = 10, visible = true) => ({ id, creature, n, mod, hp, maxHp: 10, visible });
const base = { ...S.EMPTY_COMBAT, members: ["Berald", "Dogg"], init: { "t:g1": 12, "t:g2": 12, "t:o1": 12, "p:berald": 12, "p:dogg": 5 } };
const scene = [mon("g2", "Goblin", 2, 2), mon("g1", "Goblin", 1, 2), mon("o1", "Orc", 1, 1), mon("w1", "Wolf", 1, 2)];
const pcTokens = (...names) => names.map((pc, i) => ({ id: `pc${i}`, pc, visible: true }));
let ents = S.buildEntries(scene, pcTokens("Berald", "Dogg"), base);
eq("one entry per token, numbered when there are several", ents.map((e) => e.name), ["Goblin 1", "Goblin 2", "Orc", "Berald", "Dogg", "Wolf"]);
eq("tokens of a creature share a group", ents.filter((e) => e.kind === "monster").map((e) => e.group), ["m:goblin", "m:goblin", "m:orc", "m:wolf"]);
const run = (state, n) => {
  const seen = [];
  for (let i = 0; i < n; i++) {
    state = { ...state, ...S.step(ents, state, 1) };
    seen.push(`${state.round}:${state.turn}`);
  }
  return seen;
};
eq("each goblin takes its own turn; unrolled Wolf never acts", run(base, 6), ["1:t:g1", "1:t:g2", "1:t:o1", "1:p:berald", "1:p:dogg", "2:t:g1"]);
eq("previous from first wraps back a round", S.step(ents, { ...base, round: 2, turn: "t:g1" }, -1), { turn: "p:dogg", round: 1 });
eq("previous never below round 1", S.step(ents, { ...base, round: 1, turn: "t:g1" }, -1), { turn: "p:dogg", round: 1 });
eq("Roll: one d20 per creature, shared by its tokens; joins an existing roll",
  Object.fromEntries(Object.entries(S.rollMissing(S.buildEntries([...scene, mon("g3", "Goblin", 3, 2), mon("h1", "Hobgoblin", 1, 1), mon("h2", "Hobgoblin", 2, 1)], [], { ...S.EMPTY_COMBAT, init: { "t:g1": 15 } }), { "t:g1": 15 }, () => 10)).sort()),
  { "t:g1": 15, "t:g2": 15, "t:g3": 15, "t:h1": 11, "t:h2": 11, "t:o1": 11, "t:w1": 12 });
ents = S.buildEntries(scene, pcTokens("Berald", "Dogg"), { ...base, held: ["t:o1"] });
eq("held token skipped", S.step(ents, { ...base, held: ["t:o1"], round: 1, turn: "t:g2" }, 1), { turn: "p:berald", round: 1 });
eq("current token held mid-turn: Next moves on from its slot", S.step(ents, { ...base, held: ["t:o1"], round: 1, turn: "t:o1" }, 1), { turn: "p:berald", round: 1 });
ents = S.buildEntries([mon("g1", "Goblin", 1, 2, 0), mon("g2", "Goblin", 2, 2), mon("o1", "Orc", 1, 1)], pcTokens("Berald", "Dogg"), base);
eq("0 HP alone never skips a turn", S.step(ents, { ...base, round: 3, turn: "p:dogg" }, 1), { turn: "t:g1", round: 4 });
eq("a skulled (held) one is skipped", S.step(S.buildEntries([mon("g1", "Goblin", 1, 2, 0), mon("g2", "Goblin", 2, 2), mon("o1", "Orc", 1, 1)], pcTokens("Berald", "Dogg"), { ...base, held: ["t:g1"] }), { ...base, held: ["t:g1"], round: 3, turn: "p:dogg" }, 1), { turn: "t:g2", round: 4 });
eq("0.2.0 per-creature rolls and holds still apply", (() => {
  const e = S.buildEntries([mon("g1", "Goblin", 1, 2), mon("g2", "Goblin", 2, 2)], [], { ...S.EMPTY_COMBAT, init: { "m:goblin": 9 }, held: ["m:goblin"] });
  return e.map((x) => `${x.init}/${x.held}`);
})(), ["9/true", "9/true"]);
ents = S.buildEntries([{ ...mon("g1", "Goblin", 1, 2), shown: "Goblin 1" }, { ...mon("g2", "Goblin", 2, 2, 10, false), shown: "Goblin 2" }], pcTokens("Berald", "Dogg"), { ...base, turn: "t:g1", round: 1 });
eq("public order: no HP, hidden-on-map tokens left out", S.publicOrder(ents, { ...base, turn: "t:g1", round: 1 }), {
  round: 1,
  entries: [{ name: "Goblin 1", active: true }, { name: "Berald", active: false }, { name: "Dogg", active: false }],
});
eq("public order: monsters go by their name plate, never the bestiary name",
  S.publicOrder(S.buildEntries([{ ...mon("m1", "Mimic", 1, 0), shown: "Treasure Chest" }, mon("m2", "Mind Flayer", 1, 0)], [], { ...S.EMPTY_COMBAT, init: { "t:m1": 9, "t:m2": 8 } }), S.EMPTY_COMBAT).entries.map((e) => e.name),
  ["Treasure Chest", "Creature"]);
eq("party members without a token on the map aren't in the order", S.buildEntries(scene, pcTokens("Berald"), base).filter((e) => e.kind === "pc").map((e) => e.name), ["Berald"]);
eq("hiding a token on the map doesn't hold it", S.buildEntries([mon("g1", "Goblin", 1, 2, 10, false), mon("g2", "Goblin", 2, 2)], [], S.EMPTY_COMBAT).map((e) => e.held), [false, false]);
const tieState = { ...S.EMPTY_COMBAT, members: ["Dogg"], init: { "t:g1": 13, "t:g2": 13, "p:dogg": 13, "t:o1": 9 } };
const tieScene = [mon("g1", "Goblin", 1, 2), mon("g2", "Goblin", 2, 2), mon("o1", "Orc", 1, 1)];
let tied = S.buildEntries(tieScene, pcTokens("Dogg"), tieState);
eq("ties default to monsters first", tied.map((e) => e.id), ["t:g1", "t:g2", "p:dogg", "t:o1"]);
eq("arrows only where a neighbour shares the roll", tied.map((_, i) => [S.tiedWith(tied, i, -1), S.tiedWith(tied, i, 1)]), [[false, true], [true, true], [true, false], [false, false]]);
let tb = S.moveInTie(tied, tieState, "p:dogg", -1);
tied = S.buildEntries(tieScene, pcTokens("Dogg"), { ...tieState, tiebreak: tb });
eq("move Dogg up one among the 13s", tied.map((e) => e.id), ["t:g1", "p:dogg", "t:g2", "t:o1"]);
tb = S.moveInTie(tied, { ...tieState, tiebreak: tb }, "p:dogg", -1);
tied = S.buildEntries(tieScene, pcTokens("Dogg"), { ...tieState, tiebreak: tb });
eq("...and to the top of the tie", tied.map((e) => e.id), ["p:dogg", "t:g1", "t:g2", "t:o1"]);
eq("can't move past the end of a tie", [S.moveInTie(tied, { ...tieState, tiebreak: tb }, "p:dogg", -1), S.moveInTie(tied, { ...tieState, tiebreak: tb }, "t:o1", 1)], [null, null]);
eq("a newcomer on the same roll lines up after the hand-placed ones", S.buildEntries([...tieScene, mon("g3", "Goblin", 3, 2)], pcTokens("Dogg"), { ...tieState, init: { ...tieState.init, "t:g3": 13 }, tiebreak: tb }).map((e) => e.id), ["p:dogg", "t:g1", "t:g2", "t:g3", "t:o1"]);
eq("Next follows the hand-made order", [1, 2].reduce((st) => ({ ...st, ...S.step(tied, st, 1) }), { ...tieState, tiebreak: tb, round: 1, turn: "p:dogg" }).turn, "t:g2");
eq("name plates: numbered only when there are several", [
  S.nameplate("Goblin", 2, 3), S.nameplate("", 2, 3), S.nameplate("Snarl", 1, 2), S.nameplate("Goblin", 1, 1), S.nameplate("", 1, 1),
], ["Goblin 2", "#2", "Snarl 1", "Goblin", ""]);
eq("number stripped from a renamed plate", [S.withoutNumber("Boss 2"), S.withoutNumber("Goblin"), S.withoutNumber("Kuo-Toa 12")], ["Boss", "Goblin", "Kuo-Toa"]);
{
  const sc = [mon("g1", "Goblin", 1, 2), mon("g2", "Goblin", 2, 2), mon("o1", "Orc", 1, 1)];
  const st = { ...S.EMPTY_COMBAT, members: ["Berald"], init: { "t:g1": 5, "t:g2": 5, "t:o1": 7, "p:berald": 18 }, tiebreak: { "t:g1": 1, "p:berald": 0 } };
  const re = S.rerollMonsters(S.buildEntries(sc, [], st), st, () => 20);
  eq("reroll: every monster gets a new shared roll, the PC's roll and order stay", [Object.entries(re.init).sort(), re.tiebreak], [[["p:berald", 18], ["t:g1", 22], ["t:g2", 22], ["t:o1", 21]], { "p:berald": 0 }]);
}
eq("revealed tokens leave the held list; gone or hidden ones keep waiting (undo can bring a token back)", S.releaseRevealed(
  { held: ["t:a", "t:b", "t:c", "t:x"], pending: ["t:a", "t:b", "t:c"] }, new Map([["t:a", true], ["t:b", false], ["t:x", false]]),
), { held: ["t:b", "t:c", "t:x"], pending: ["t:b", "t:c"], downed: [] });
eq("a revealed token is no longer downed", S.releaseRevealed({ held: ["t:a", "t:b"], pending: ["t:a", "t:b"], downed: ["t:a", "t:b"] }, new Map([["t:a", true], ["t:b", false]])), { held: ["t:b"], pending: ["t:b"], downed: ["t:b"] });
eq("nothing pending, or nothing changed: no write", [S.releaseRevealed({ held: ["t:a"] }, new Map()), S.releaseRevealed({ held: ["t:a"], pending: ["t:a"] }, new Map([["t:a", false]]))], [null, null]);
// ------------------------------------------------------------ theatre of the mind
eq("a token the GM renamed is listed by its name plate; others by the statblock", S.buildEntries([{ id: "a", creature: "Bandit Captain", n: 1, mod: 2, hp: 5, maxHp: 5, visible: true, plate: "Guard 2" }, { id: "b", creature: "Goblin", n: 1, mod: 2, hp: 5, maxHp: 5, visible: true }], [], S.EMPTY_COMBAT).map((e) => e.name).sort(), ["Goblin", "Guard 2"]);
{
  const mon2 = (id, creature, n, mod, hp = 7) => ({ id, creature, n, mod, hp, maxHp: 7, visible: true, shown: "" });
  const tok = [mon2("b", "Dragon", 1, 5, 200), mon2("g1", "Goblin", 1, 2), mon2("g2", "Goblin", 2, 2)];
  const base = { ...S.EMPTY_COMBAT, init: { "t:g1": 14, "t:g2": 14, "p:berald": 12 } };
  let e = S.buildEntries(tok, [{ id: "pc1", pc: "Berald", visible: true }], { ...base, twice: ["t:b"], lair: true });
  eq("a boss that acts twice: counts 20 and 10; the lair action sits at 20 after the boss", e.map((x) => `${x.name}:${x.init}`), ["Dragon:20", "Lair action:20", "Goblin 1:14", "Goblin 2:14", "Berald:12", "Dragon (2nd turn):10"]);
  eq("the second turn shares the boss's tokens, so HP is one pool", [e[5].tokens === e[0].tokens, e[5].repeat], [true, "t:b"]);
  eq("Roll: the boss's fixed counts don't become the goblins' shared roll or get rolled", S.rollMissing(S.buildEntries(tok, [], { ...S.EMPTY_COMBAT, twice: ["t:b"] }), {}, () => 5), { "t:g1": 7, "t:g2": 7 });
  eq("Reroll leaves the repeat and fixed entries alone", Object.keys(S.rerollMonsters(e, base, () => 5).init).sort(), ["p:berald", "t:g1", "t:g2"]);
  eq("a full round visits the boss twice, then the lair", (() => { let st = { ...base, twice: ["t:b"], lair: true, round: 0, turn: null }; const seen = []; for (let i = 0; i < 7; i++) { const en = S.buildEntries(tok, [{ id: "pc1", pc: "Berald", visible: true }], st); st = { ...st, ...S.step(en, st, 1) }; seen.push(st.turn + "@" + st.round); } return seen; })(), ["t:b@1", "x:lair@1", "t:g1@1", "t:g2@1", "p:berald@1", "t:b+2@1", "t:b@2"]);
  eq("players see the boss twice and the lair action", S.publicOrder(e, { ...base, turn: "x:lair" }).entries.map((x) => `${x.name}${x.active ? "*" : ""}`), ["Creature", "Lair action*", "Creature", "Creature", "Berald", "Creature"]);
  eq("skulling the boss (held) takes both turns out", S.acting(S.buildEntries(tok, [], { ...base, twice: ["t:b"], held: ["t:b"] })).map((x) => x.id), ["t:g1", "t:g2"]);
}
{
  const st = { ...S.EMPTY_COMBAT, init: { "t:a": 5, "t:gone": 9, "p:x": 3, "m:goblin": 4 }, held: ["t:gone", "t:a"], pending: ["t:gone"], downed: ["t:gone"], tiebreak: { "t:gone": 0, "p:x": 1 } };
  eq("pruneGone forgets tokens that left the map, keeps PCs and old group keys", S.pruneGone(st, new Set(["t:a"])), { init: { "t:a": 5, "p:x": 3, "m:goblin": 4 }, tiebreak: { "p:x": 1 }, held: ["t:a"], pending: [], downed: [], twice: [] });
  eq("pruneGone: nothing gone, no write", S.pruneGone({ ...st, init: { "t:a": 5 }, held: ["t:a"], pending: [], downed: [], tiebreak: {} }, new Set(["t:a"])), null);
  const g = { name: "Goblin", hp: 7, maxHp: 7, ac: 15, init: 2 };
  let t = S.addCombatants(S.EMPTY_THEATRE, g, 3);
  eq("players' default names are the lowest free number", t.combatants.map((c) => c.display), ["Creature 1", "Creature 2", "Creature 3"]);
  t = S.addCombatants(S.removeEntry(t, "t:c2", []), g, 2);
  eq("...a freed number is reused, the others keep theirs", t.combatants.map((c) => c.display), ["Creature 1", "Creature 3", "Creature 2", "Creature 4"]);
  t = S.updateCombatant(S.updateCombatant(t, "t:c1", { display: "Cultist" }), "t:c3", { display: "cultist" });
  eq("a name another creature already has gets a number", t.combatants.map((c) => c.display).slice(0, 2), ["Cultist", "cultist 2"]);
  eq("renaming a creature to its own name is left alone", S.updateCombatant(t, "t:c1", { display: "Cultist" }).combatants[0].display, "Cultist");
  eq("stored rev survives a read; missing means 0", [S.readTheatre({ rev: 7 }).rev, S.readTheatre({}).rev], [7, 0]);
  const d = S.removeEntry({ ...t, combat: { ...t.combat, held: ["t:c1"], pending: ["t:c1"], downed: ["t:c1"] } }, "t:c1", []);
  eq("removing a creature clears its downed and waiting marks", [d.combat.held, d.combat.pending, d.combat.downed], [[], [], []]);
}
{
  const gob = { name: "Goblin", hp: 7, maxHp: 7, ac: 15, init: 2 };
  let t = S.addCombatants(S.EMPTY_THEATRE, gob, 2);
  t = S.addCombatants(t, { name: "Orc", hp: 15, maxHp: 15, ac: null, init: 1 }, 1);
  t = S.addPcs(S.addPcs(t, ["Berald", "Dogg"]), ["berald", "Zed"]);
  eq("combatants are numbered per creature, with plain default names for players", [t.combatants.map((c) => `${c.creature} ${c.n}`), t.combatants.map((c) => c.display), t.pcs], [["Goblin 1", "Goblin 2", "Orc 1"], ["Creature 1", "Creature 2", "Creature 3"], ["Berald", "Dogg", "Zed"]]);
  eq("a later batch fills gaps and keeps counting", S.addCombatants(S.removeEntry(t, "t:c1", S.buildEntries(...Object.values(S.theatreTokens(t)), t.combat)), gob, 2).combatants.map((c) => `${c.id}:${c.creature} ${c.n}`), ["c2:Goblin 2", "c3:Orc 1", "c4:Goblin 1", "c5:Goblin 3"]);
  const tok = S.theatreTokens(t);
  const ents = S.buildEntries(tok.monsters, tok.pcs, { ...t.combat, init: { "t:c1": 15, "t:c2": 15, "t:c3": 9, "p:berald": 12, "p:dogg": 4, "p:zed": 20 } });
  eq("the list builds a turn order like tokens do: one shared roll per creature, PCs by their typed roll", ents.map((e) => `${e.name}:${e.init}`), ["Zed:20", "Goblin 1:15", "Goblin 2:15", "Berald:12", "Orc:9", "Dogg:4"]);
  eq("players get their display names, PCs by name", S.publicOrder(ents, { ...t.combat, turn: "t:c1", round: 1 }).entries.map((e) => e.name), ["Zed", "Creature 1", "Creature 2", "Berald", "Creature 3", "Dogg"]);
  eq("renamed for players", S.publicOrder(S.buildEntries(S.theatreTokens(S.updateCombatant(t, "t:c3", { display: "Cloaked figure" })).monsters, [], { ...t.combat, init: { "t:c3": 5 } }), t.combat).entries.map((e) => e.name), ["Cloaked figure"]);
  eq("hp changes stick to the combatant", S.updateCombatant(t, "t:c1", { hp: 3 }).combatants.map((c) => c.hp), [3, 7, 15]);
  // removing the one whose turn it is moves the turn back one, so Next carries on without a new round
  const live = { ...t, combat: { ...t.combat, round: 3, turn: "t:c2", init: { "t:c1": 15, "t:c2": 15, "t:c3": 9 } } };
  const liveEntries = S.buildEntries(S.theatreTokens(live).monsters, S.theatreTokens(live).pcs, live.combat);
  const afterRemove = S.removeEntry(live, "t:c2", liveEntries);
  const nextTurn = S.step(S.buildEntries(S.theatreTokens(afterRemove).monsters, S.theatreTokens(afterRemove).pcs, afterRemove.combat), afterRemove.combat, 1);
  eq("removing the active combatant: turn goes to the previous one, Next continues in the same round", [afterRemove.combat.turn, nextTurn.round, nextTurn.turn, afterRemove.combatants.length, "t:c2" in afterRemove.combat.init], ["t:c1", 3, "t:c3", 2, false]);
  const first = S.removeEntry({ ...live, combat: { ...live.combat, turn: "t:c1" } }, "t:c1", liveEntries);
  eq("removing the first in the order keeps the round", S.step(S.buildEntries(S.theatreTokens(first).monsters, S.theatreTokens(first).pcs, first.combat), first.combat, 1), { turn: "t:c2", round: 3 });
  eq("removing a PC", S.removeEntry(t, "p:dogg", ents).pcs, ["Berald", "Zed"]);
  eq("clear keeps only the party choice", S.clearTheatre({ ...live, combat: { ...live.combat, party: "LiS", members: ["Berald"] } }), { ...live, combatants: [], pcs: [], combat: { ...S.EMPTY_COMBAT, party: "LiS", members: ["Berald"] } });
  eq("stored state with gaps still reads", S.readTheatre({ active: true, combatants: "nope" }), { ...S.EMPTY_THEATRE, active: true });
}
eq("numbering fills gaps", [S.nextNumbers([1, 3], 2), S.nextNumbers([], 3)], [[2, 4], [1, 2, 3]]);
eq("numeric sort: Goblin 2 before Goblin 10", S.buildEntries([mon("a", "Goblin", 10, 2), mon("b", "Goblin", 2, 2)], [], { ...S.EMPTY_COMBAT, init: { "t:a": 5, "t:b": 5 } }).map((e) => e.name), ["Goblin 2", "Goblin 10"]);
eq("nothing rolled: no turn", S.step(S.buildEntries([mon("g1", "Goblin", 1, 2)], [], S.EMPTY_COMBAT), S.EMPTY_COMBAT, 1), { turn: null, round: 0 });
eq("d20 range", [S.rollD20(() => 0), S.rollD20(() => 0.999)], [1, 20]);

// ------------------------------------------------------------ insert party
const picked = (names) => names.map((name) => ({ name }));
const asObj = (r) => ({ matched: Object.fromEntries(r.matched), unmatched: r.unmatched });
eq("exact names match (any case/punctuation)", asObj(S.matchPicks(picked(["dogg", "Berald"]), ["Berald", "Dogg"])), { matched: { Berald: 1, Dogg: 0 }, unmatched: [] });
eq("full name on the image matches a short PC name", asObj(S.matchPicks(picked(["Berald Barclay", "Wolf"]), ["Berald"])), { matched: { Berald: 0 }, unmatched: [1] });
eq("token label counts as its name", asObj(S.matchPicks([{ name: "token-01", label: "Yorik" }], ["Yorik"])), { matched: { Yorik: 0 }, unmatched: [] });
eq("ambiguous prefixes aren't guessed", asObj(S.matchPicks(picked(["Val A", "Val B"]), ["Val"])), { matched: {}, unmatched: [0, 1] });
eq("an image is used once", asObj(S.matchPicks(picked(["Dogg"]), ["Dogg", "Dogg Jr"])), { matched: { Dogg: 0 }, unmatched: [] });
eq("row centred on the view", S.rowPositions({ x: 500, y: 300 }, 3, 150), [{ x: 350, y: 300 }, { x: 500, y: 300 }, { x: 650, y: 300 }]);

// ------------------------------------------------------------ encounter blocks (as YAML decodes them)
// "- 1: Drowned Master" -> {1: "Drowned Master"}; "- 5:Gargoyle" -> "5:Gargoyle"; "- " -> null
eq("vault block shapes", S.parseEncounterBlock({ name: "Foyer", party: "Current", creatures: [{ 5: "Gargoyle" }, "3:Swarm of Bats", null, "Owlbear"] }), {
  name: "Foyer", party: "Current",
  creatures: [{ name: "Gargoyle", count: 5 }, { name: "Swarm of Bats", count: 3 }, { name: "Owlbear", count: 1 }],
});
eq("Initiative Tracker extras: hp, ac, mod, hidden, ally", ["2: Goblin, 10, 15, 3", "Wolf, ally", "Shadow, hidden", { 3: ["Orc", 20] }, { creature: "Ogre", hp: 70, hidden: true }].map(S.parseCreature), [
  { name: "Goblin", count: 2, hp: 10, ac: 15, mod: 3 },
  { name: "Wolf", count: 1, ally: true },
  { name: "Shadow", count: 1, hidden: true },
  { name: "Orc", count: 3, hp: 20 },
  { name: "Ogre", count: 1, hp: 70, hidden: true },
]);
eq("same creature listed twice adds up", S.parseEncounterBlock({ creatures: ["2: Goblin", "Goblin", "Goblin, 10"] }).creatures, [{ name: "Goblin", count: 3 }, { name: "Goblin", count: 1, hp: 10 }]);
eq("no name / no creatures is fine", S.parseEncounterBlock(null), { name: undefined, party: undefined, creatures: [] });
eq("summary", S.summarize([{ name: "Goblin", count: 12 }, { name: "Hobgoblin Iron Chaplain", count: 1 }]), "Goblin ×12, Hobgoblin Iron Chaplain");

// ------------------------------------------------------------ map snapshot
eq("snapshot counts creatures in first-seen order", S.encounterFromTokens(["Goblin", "Ogre", "Goblin", "Goblin"], " Ambush ", 5), {
  id: "map:5", name: "Ambush", from: "Owlbear map", creatures: [{ name: "Goblin", count: 3 }, { name: "Ogre", count: 1 }], addedAt: 5,
});
eq("snapshot with nothing is null", S.encounterFromTokens(["", "  "], "x"), null);
eq("snapshot default name is dated", S.encounterFromTokens(["Wolf"], "", Date.UTC(2026, 11, 6)).name, "Map encounter 2026-12-06");

// ------------------------------------------------------------ theatre -> map
{
  const combat = {
    round: 2, turn: "t:c2", party: "Heroes", members: ["Ana"], lair: true,
    init: { "t:c1": 12, "t:c2": 17, "t:c9": 4, "p:ana": 15, "x:lair": 20 },
    held: ["t:c3", "t:c4", "p:bo"], downed: ["t:c4"], pending: [], tiebreak: { "t:c1": 1, "t:c9": 2 }, twice: ["t:c2", "t:c9"],
  };
  const ids = new Map([["t:c1", "t:A"], ["t:c2", "t:B"], ["t:c3", "t:C"], ["t:c4", "t:D"]]); // c9 wasn't placed
  const m = S.combatForMap(combat, ids);
  eq("monster ids move, PCs and lair stay, unplaced dropped", m.init, { "t:A": 12, "t:B": 17, "p:ana": 15, "x:lair": 20 });
  eq("turn, tiebreak and twice follow", [m.turn, m.tiebreak, m.twice], ["t:B", { "t:A": 1 }, ["t:B"]]);
  eq("held keeps PCs; held but not downed monsters wait to be revealed", [m.held, m.downed, m.pending], [["t:C", "t:D", "p:bo"], ["t:D"], ["t:C"]]);
  eq("round, party and lair are carried", [m.round, m.party, m.members, m.lair], [2, "Heroes", ["Ana"], true]);
  eq("a turn on an unplaced creature becomes none", S.combatForMap({ ...combat, turn: "t:c9" }, ids).turn, null);
}

// ------------------------------------------------------------ scripts in layouts
const loop = (code) => { try { return new Function(S.P.guardLoops(code))(); } catch (e) { return e.message; } };
eq("a script without loops stays as it is", S.P.guardLoops("const format = 1; // for it\nreturn format"), "const format = 1; // for it\nreturn format");
eq("loops still do what they did", [
  "let s = 0; for (let i = 0; i < 5; i++) s += i; return s",
  "let s = 0; for (const x of [1, 2]) { for (const y of [3, 4]) s += x * y } return s",
  "let i = 0; do i++; while (i < 7); return i",
  "let i = 0; while (true) { if (++i > 3) break; } return i",
  "let s = ''; outer: for (const a of 'ab') for (const b of 'xy') { if (b === 'y') continue outer; s += a + b } return s",
  "if (true) for (const k in { a: 1 }) return k; else return 2",
].map(loop), [10, 21, 7, 4, "axbx", "a"]);
eq("...but not forever", ["for (let i = 0; i < 5;) {}", "for (;;);", "while (true);", "do {} while (true)", "while (1) while (1) {}"].map(loop), Array(5).fill("a loop in it never ends"));
eq("lines keep their numbers", S.P.guardLoops("a\nfor (;;) {\n}\nb").split("\n").length, 4);
eq("where a mistake is", ["return 1 +", "const a = 1;\nconst b = (2;\nreturn b", "if (x) {\n  return 1\n", "return 1"].map(S.P.mistakeLine), [1, 2, 2, null]);
const scripted = [
  { type: "group", id: "a", nested: [{ type: "property", id: "b", properties: ["ac"], display: "AC", callback: "return 1" }] },
  { type: "ifelse", id: "c", conditions: [{ condition: "return (", nested: [{ type: "group", id: "d", nested: [{ type: "javascript", id: "e", code: "x x" }] }] }, { condition: "", nested: [] }] },
];
eq("scripts are found everywhere", [...S.P.scripts(scripted)].map((s) => s.code), ["return 1", "return (", "x x"]);
eq("...with the ones that have a mistake", S.P.mistaken(scripted), ["Only if", "Script"]);
const insides = [{ id: "1", blocks: [] }, { id: "2", blocks: [{ type: "group", id: "g", nested: [{ type: "layout", id: "l", layout: "1" }] }] }, { id: "3", blocks: [{ type: "ifelse", id: "i", conditions: [{ condition: "", nested: [{ type: "layout", id: "m", layout: "2" }] }] }] }, { id: "4", blocks: [] }];
eq("layouts that would end up in themselves", ["1", "2", "3", "4"].map((l) => S.P.wouldRepeat("1", l, insides)), [true, true, true, false]);

// ------------------------------------------------------------ Initiative Tracker import (test/fixtures)
const itData = JSON.parse(await readFile(join(root, "test", "fixtures", "initiative-tracker.json"), "utf8"));
const imp = S.importInitiativeTracker(itData, 1);
eq("imports every party and player", [imp.parties.length, imp.players.length], [itData.parties.length, itData.players.filter((p) => p.player !== false).length]);
eq("LiS party members", imp.parties.find((p) => p.name === "LiS").members, ["Berald", "Dogg", "Malakyr", "Steffan", "Valco", "Ezekiel", "Yorik"]);
const byName = (cs) => [...cs].sort((a, b) => a.name.localeCompare(b.name));
eq("saved encounters keep monsters only, grouped", byName(imp.encounters.find((e) => e.name === "Goblin Ambush (Bane)").creatures), byName([
  { name: "Hobgoblin Iron Chaplain", count: 1 }, { name: "Hobgoblin Regular", count: 4 }, { name: "Goblin", count: 12 },
]));
eq("all 7 saved encounters, stable ids", imp.encounters.map((e) => e.id).length === 7 && imp.encounters.every((e) => e.id.startsWith("it:") && e.from === "Initiative Tracker"), true);

// ------------------------------------------------------------ search on real vault names
const vault = join(root, "..", "campaign-master", "Campaign", "Statblocks");
if (existsSync(vault)) {
  const names = (await readdir(vault)).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  const search = new S.BestiarySearch(names.map((name) => ({ name, hp: 1, ac: 10, init: 0, cr: "1" })));
  const top = (q) => search.search(q, 3).map((e) => e.name)[0];
  eq(`"Kuo Toa" finds Kuo-Toa (${names.length} vault creatures)`, top("Kuo Toa"), "Kuo-Toa");
  eq('"ghoul" finds Ghoul', top("ghoul"), "Ghoul");
  eq('"adult red" finds Adult Red Dragon', top("adult red"), "Adult Red Dragon");
  eq('"flame skull" finds Flameskull', top("flame skull"), "Flameskull");
  eq("find() is exact on the loose key", search.find("kuo toa")?.name, "Kuo-Toa");
} else {
  console.log("SKIP  vault search checks (campaign-master not checked out next to this repo)");
}

// ------------------------------------------------------------ statblock layouts
const lay = (id, name, n = 1) => ({ id, name, blocks: Array.from({ length: n }, (_, i) => ({ id: `b${i}` })) });
const data = (...layouts) => ({ default: "x", layouts, defaultLayouts: {} });
const names = (d) => d.layouts.map((l) => l.name);
const uniqueIds = (d) => new Set(d.layouts.map((l) => l.id)).size === d.layouts.length;
let d = data(lay("x", "New Layout", 2), lay("x", "Mine"));
S.repairLayoutIds(d, { adoptUnnamed: true });
eq("shared ID: the unnamed newer edit takes the name, the ID and so the default", [names(d), d.layouts[0].id, uniqueIds(d)], [["Mine", "Mine (old)"], "x", true]);
d = data(lay("x", "A"), lay("x", "B"), lay("y", "C"), lay("y", "C"));
S.repairLayoutIds(d);
eq("shared ID otherwise: the one that was drawn keeps it; names kept unless equal", [names(d), d.layouts[1].id, d.layouts[3].id, uniqueIds(d)], [["A", "B", "C (2)", "C"], "x", "y", true]);
d = data(lay("x", "New Layout"), lay("y", "B"));
eq("nothing to repair, nothing changed", [S.repairLayoutIds(d, { adoptUnnamed: true }), names(d)], [[], ["New Layout", "B"]]);
d = data(lay("", "A"), lay(undefined, "B"));
S.repairLayoutIds(d);
eq("layouts without an ID get one", d.layouts.every((l) => l.id) && uniqueIds(d), true);

const at = (s) => new Date(2026, 0, 1, 10, 0, s);
const files = Array.from({ length: 12 }, (_, i) => S.snapshotFileName("before-change", at(i + 10)));
const start = S.snapshotFileName("startup", at(1));
const manual = Array.from({ length: 12 }, (_, i) => S.snapshotFileName("manual", at(i + 30)));
eq("pruning keeps ten of a kind, other kinds, by-hand ones and other files", S.snapshotsToPrune([...files, start, ...manual, "notes.json"], 10).sort(), files.slice(0, 2));
const snap = S.parseSnapshot(JSON.stringify(S.makeSnapshot(S.layoutState(data(lay("x", "A", 3))), "startup", at(1))));
eq("other JSON isn't taken for a snapshot", [S.parseSnapshot('{"layouts":[]}'), S.parseSnapshot("oops")], [null, null]);
d = data(lay("x", "A", 1));
S.addLayoutBack(d, snap.layouts[0], "restored");
eq("a layout comes back beside a changed one of the same name", [names(d), uniqueIds(d)], [["A", "A (restored)"], true]);
d = data(lay("x", "A", 3));
eq("...but not if it's there unchanged", [S.addLayoutBack(d, snap.layouts[0], "restored"), d.layouts.length], [null, 1]);
d = data(lay("z", "Z"));
S.restoreSnapshot(d, snap);
eq("restoring all replaces the lot", names(d), ["A"]);

// ------------------------------------------------------------ line breaks in quotes
const { load: yaml } = require("js-yaml");
const parse = (s) => yaml(S.escapeLineBreaks(s));
eq("a line break in quotes is a line break, however it's indented", parse('a: "one\n  two\n\nthree"\nb: 1'), { a: "one\ntwo\n\nthree", b: 1 });
eq("...in traits, in single quotes, and with Windows line ends", parse("t:\n  - name: X\n    desc: 'it''s \"a\" \\d\n      b'\n  - desc: \"c\r\n      d\"\n"), { t: [{ name: "X", desc: "it's \"a\" \\d\nb" }, { desc: "c\nd" }] });
eq("quotes that don't open quoted text are left alone", parse("speed: 30' fly 5'\nx: he said \"hi\n  there\" ok\n# don't\ny: [\"a\", 'b']\nz: |\n  \"q\n  r\n"), { speed: "30' fly 5'", x: 'he said "hi there" ok', y: ["a", "b"], z: '"q\nr\n' });
eq("escapes in quotes keep their meaning", parse('a: "x \\"y\\" \\\\n z\\n1\n2"'), { a: 'x "y" \\n z\n1\n2' });
eq("unclosed quotes are left for the parser", S.escapeLineBreaks('a: "one\n  two'), 'a: "one\n  two');
eq("inside or outside quotes at the cursor", [S.endsInQuotes('a: "one\n tw'), S.endsInQuotes('a: "one"\nb'), S.endsInQuotes("a: 30'\nb")], [true, false, false]);
const lb = 'tactics: "One.\\nTwo [[X]].\\n\\nThree."\nt:\n  - name: S\n    desc: "a\\n    b\\nc \\\\n d"\nplain: a\\nb\n';
const conv = S.realLineBreaks(lb);
eq("converting \\n: real breaks, except before indented text and outside double quotes", [conv.text, conv.count, conv.kept], ['tactics: "One.\n  Two [[X]].\n\n  Three."\nt:\n  - name: S\n    desc: "a\\n    b\n      c \\\\n d"\nplain: a\\nb\n', 4, 1]);
eq("...reads the same as before", parse(conv.text), parse(lb));
eq("only statblock code blocks are touched", S.mapStatblocks("a\n```js\nx\n```\n```statblock\ny\n```\n```\nz\n```", (s) => s.toUpperCase()), "a\n```js\nx\n```\n```statblock\nY\n```\n```\nz\n```");

// ------------------------------------------------------------ problems, new creatures, field defaults
const problem = (s) => { const p = S.findProblem(s); return p && [p.line, p.message.slice(0, 32)]; };
eq("a good statblock has no problem", [problem('name: A\ndesc: "one\n  two"\n'), problem("")], [null, null]);
eq("problems are found on the right line, in plain words", [
  problem('name: A\ndesc: "one\n  two\nac: 1'),
  problem('name: A\ndesc: "one\n  two\n\n  three"\nac: 12: 3'),
  problem("name: A\nac: 1\nac: 2"),
  problem('t: "a\n  b"\nname: A\nac 12\nhp: 3'),
  problem("name: A\ntraits:\n\t- name: X"),
  problem("just text"),
], [
  [2, "The quote opened on this line is"],
  [6, "There's a second colon in this t"],
  [3, "This field is in the statblock t"],
  [4, "This isn't a field with a value."],
  [3, "This line is indented with a tab"],
  [1, "A statblock is a list of fields,"],
]);
eq("a template isn't a creature until it has a name or something in it", [
  { name: "New Monster", stats: [10, 10], speed: "30ft", cr: 0, ac: null, actions: [{ name: null, desc: null }], traits: null },
  { name: "New Monster", ac: 12 }, { name: "Imp" }, { creature: "Imp" }, null, { traits: [{ name: "X" }] },
].map(S.isUnfinished), [true, false, false, false, true, false]);
eq("proficiency by CR", ["1/8", 0, 4, 5, "9", 17, 30].map(S.proficiency), [2, 2, 2, 3, 4, 6, 9]);
const spells = S.fillDefault(S.fieldDefault("spells"), { name: "Jack Frost", cr: "9", hit_dice: "(22d10 + 44)", stats: [16, 14, 14, 14, 12, 18] });
eq("spells come with name, level, DC and attack filled in", [spells.text.split("\n")[1], spells.text.split("\n").length, spells.line, spells.ch], ['  - "The Jack Frost is a 22nd-level spellcaster. Its spellcasting ability is Charisma (spell save DC 16, +8 to hit with spell attacks). It has the following spells prepared:"', 12, 2, 25]);
eq("every default is valid", Object.keys(S.FIELD_DEFAULTS).filter((f) => { const p = S.findProblem(S.fillDefault(S.fieldDefault(f), {}).text); return p !== null; }), []);
eq("own defaults win; unknown fields follow the layout", [S.fieldDefault("traits", { traits: "traits: x" }), S.fieldDefault("ac"), S.fieldDefault("lair", {}, "traits").split("\n")[0]], ["traits: x", "ac: ", "lair:"]);
eq("fields a script reads are found", S.fieldsInCode('monster.cr_role ? monster.stats?.[2] : monster["hit_dice"]; monster.toString(); mymonster.x'), ["cr_role", "stats", "hit_dice"]);

// ------------------------------------------------------------ bestiary view
const rows = [
  { name: "Imp", cr: 1, type: "Fiend (devil)", size: "Tiny", cr_role: "Skirmisher", ac: 13, hp: 10 },
  { name: "Archmage", cr: "12", type: "humanoid", size: "Medium", cr_role: "Controller", environment: "Urban, Arctic" },
  { name: "Rat", cr: "1/8", type: "beast", size: "tiny" },
  { name: "Orc", cr: "1/2", type: "Humanoid", size: "Medium", ac: "9 (hide)" },
  { name: "Thing", type: "beast", size: "Huge" },
  { name: "New Monster", cr: 0 },
].map((c) => S.toRow(c, `${c.name}.md`, { environment: ["[[Places/Swamp|Swamp]]", "[[Forest]]"] })).filter(Boolean);
const named = (list) => list.map((r) => r.name).join();
eq("rows sort by CR as a number, without a CR last either way", [named(S.sortRows(rows, "cr", false)), named(S.sortRows(rows, "cr", true))], ["Rat,Orc,Imp,Archmage,Thing", "Archmage,Imp,Orc,Rat,Thing"]);
eq("sizes sort by size, AC by number", [named(S.sortRows(rows, "size", false)), named(S.sortRows(rows, "ac", true)).slice(0, 7)], ["Imp,Rat,Archmage,Orc,Thing", "Imp,Orc"]);
const only = (f) => named(S.filterRows(rows, { ...S.NO_FILTERS, ...f }));
eq("filters", [only({ crMin: "0.5", crMax: "1" }), only({ crMin: "1", crMax: "0.5" }), only({ type: ["humanoid"], size: ["Medium"] }), only({ type: ["Fiend", "Beast"] }), only({ environment: ["forest", "urban"] }), only({ search: "ar ma" }), only({ role: ["controller", "Skirmisher"] })],
  ["Imp,Orc", "Imp,Orc", "Archmage,Orc", "Imp,Rat,Thing", "Imp,Archmage,Rat,Orc,Thing", "Archmage", "Imp,Archmage"]);
eq("the statblock's environment wins over frontmatter", [rows[1].environment, rows[0].environment], [["Urban", "Arctic"], ["Swamp", "Forest"]]);
const choices = S.filterChoices(rows);
eq("filters offer what's there, once", [choices.cr.map((c) => c.label), choices.type, choices.size], [["1/8", "1/2", "1", "12"], ["beast", "Fiend", "humanoid"], ["Tiny", "Medium", "Huge"]]);

// ------------------------------------------------------------ layout editor
const T = S.T;
const tree = () => [
  { type: "property", id: "a", properties: ["ac"] },
  { type: "group", id: "g", nested: [{ type: "property", id: "b" }, { type: "inline", id: "r", nested: [{ type: "text", id: "c" }, { type: "text", id: "d" }] }] },
  { type: "collapse", id: "k", nested: [{ type: "group", id: "kg", nested: [{ type: "text", id: "e" }] }] },
  { type: "ifelse", id: "i", conditions: [{ condition: "x", nested: [{ type: "group", id: "ig", nested: [] }] }] },
];
/** "a g(b r(c d)) ..." */
const outline = (list) => list.map((b) => { const inner = b.nested ?? b.conditions?.flatMap((c) => c.nested); return b.id + (inner ? `(${outline(inner)})` : ""); }).join(" ");
const moved = (id, target) => { const t = tree(); const ok = T.move(t, id, target); return ok ? outline(t) : false; };
const stepped = (id, way) => { const t = tree(); const target = T.step(t, id, way); return target ? (T.move(t, id, target), outline(t)) : null; };
eq("blocks move within a list, into groups and out", [moved("a", { parent: null, index: 3 }), moved("c", { parent: "r", index: 2 }), moved("d", { parent: null, index: 0 }), moved("a", { parent: "ig", index: 0 })], [
  "g(b r(c d)) k(kg(e)) a i(ig())", "a g(b r(d c)) k(kg(e)) i(ig())", "d a g(b r(c)) k(kg(e)) i(ig())", "g(b r(c d)) k(kg(e)) i(ig(a))"]);
eq("moves that can't be are refused", [moved("g", { parent: "r", index: 0 }), moved("g", { parent: "g", index: 0 }), moved("a", { parent: null, index: 1 }), moved("kg", { parent: null, index: 0 }), moved("a", { parent: "k", index: 0 }), moved("a", { parent: "b", index: 0 })], [false, false, false, false, false, false]);
eq("buttons step one place", [stepped("g", "up"), stepped("a", "down"), stepped("a", "up"), stepped("a", "in"), stepped("k", "in"), stepped("c", "out"), stepped("e", "out"), stepped("a", "out")], [
  "g(b r(c d)) a k(kg(e)) i(ig())", "g(b r(c d)) a k(kg(e)) i(ig())", null, "g(a b r(c d)) k(kg(e)) i(ig())", "a g(b r(c d) k(kg(e))) i(ig())", "a g(b r(d) c) k(kg(e)) i(ig())", "a g(b r(c d)) k(kg()) e i(ig())", null]);
const t1 = tree(); T.remove(t1, "r"); T.insert(t1, { type: "text", id: "n" }, { parent: "kg", index: 0 });
eq("removing and adding", [outline(t1), T.remove(t1, "kg"), T.insert(t1, { type: "text", id: "z" }, { parent: "nope", index: 0 })], ["a g(b) k(kg(n e)) i(ig())", false, false]);
let nth = 0; const twins = [{ type: "text", id: "x" }, { type: "group", nested: [{ type: "text", id: "x" }] }]; T.giveIds(twins, () => `new${++nth}`);
eq("every block gets its own ID", outline(twins), "x new1(new2)");
const h = new T.History([1]); h.push([1, 2], "t"); h.push([1, 2, 3], "t"); h.push([9]); h.push([9]);
eq("undo takes typing back in one go, and redo returns", [h.undo(), h.undo(), h.canUndo, h.redo(), h.redo(), h.canRedo], [[1, 2, 3], [1], false, [1, 2, 3], [9], false]);
const sampled = T.withSamples({ name: "Imp", ac: 13, actions: [{ name: null }] }, new Map([["ac", "property"], ["actions", "traits"], ["stats", "property"], ["lair", "traits"], ["pet", "text"], ["image", "image"], ["odd", undefined], ["cr_role", undefined]]));
eq("samples only fill the gaps, in a shape that fits", [[...sampled.sampled].join(), sampled.creature.ac, sampled.creature.stats.length, sampled.creature.lair[0].name, sampled.creature.pet], ["actions,stats,lair,pet", 13, 6, "Sample", "Sample pet"]);
const Y = S.Y;
const dflt = { primaryColor: "#111", fontColor: "primaryColor", headingFontColor: "fontColor", ruleColor: "#222", contentFontSize: "14px" };
const css = { ruleColor: "primaryColor", obsidian: { primaryColor: "#eee" } };
eq("colours follow each other, and dark mode's own", [Y.resolve(css, "headingFontColor", "none", dflt), Y.resolve(css, "ruleColor", "none", dflt), Y.resolve(css, "ruleColor", "obsidian", dflt), Y.resolve({ fontColor: "headingFontColor" }, "fontColor", "none", dflt)], ["#111", "#111", "#eee", null]);
eq("nothing can follow what follows it", [Y.linkable({}, "primaryColor", "none", dflt).includes("fontColor"), Y.linkable({}, "primaryColor", "none", dflt).includes("headingFontColor"), Y.linkable({}, "headingFontColor", "none", dflt).includes("primaryColor"), Y.linkable({}, "primaryColor", "none", dflt).includes("contentFontSize")], [false, false, true, false]);
const edited = structuredClone(css); Y.setStyle(edited, "primaryColor", null, "obsidian"); Y.setStyle(edited, "ruleColor", "#333", "none"); Y.setStyle(edited, "barColor", "#444", "moonstone");
eq("setting and resetting, with nothing empty left behind", edited, { ruleColor: "#333", moonstone: { barColor: "#444" } });
const vars = new Map(Y.variables(css, "obsidian", dflt));
eq("the variables a layout comes to", [vars.get("--statblock-primary-color"), vars.get("--statblock-rule-color"), vars.get("--statblock-rule-spacing"), vars.get("--statblock-content-line-height"), Y.variables({}, "none", dflt).length], ["#eee", "var(--statblock-primary-color)", "0.5em", "initial", 0]);
eq("sizes", [Y.parseSize("1.5em"), Y.parseSize("0"), Y.parseSize("auto"), Y.sliderRange({ kind: "size", max: 48 }, { amount: 60, unit: "px" }), Y.sliderRange({ kind: "size", max: 48 }, { amount: 1, unit: "em" })], [{ amount: 1.5, unit: "em" }, { amount: 0, unit: "" }, null, { min: 0, max: 60, step: 1 }, { min: 0, max: 3, step: 0.05 }]);
eq("fonts are quoted when they need it", [Y.fontValue("Avenir Next LT Pro"), Y.fontValue("Georgia, serif"), Y.fontValue("var(--font-text)"), Y.fontName('"Avenir Next LT Pro"')], ['"Avenir Next LT Pro"', "Georgia, serif", "var(--font-text)", "Avenir Next LT Pro"]);
eq("the fullest creature", [T.fullest([{ name: "A", ac: 1 }, { name: "B", ac: 1, hp: 2 }, { name: "C", x: 1, y: 2, z: 3 }], ["ac", "hp"]).name, T.fullest([], [])], ["B", null]);

{
  const { load } = await import("js-yaml");
  const add = (source, ...values) => S.addEnvironment(source, values, (s) => load(s));
  eq("an environment goes under the type", add("name: Imp\ntype: fiend\nac: 13\n", "Forest"), "name: Imp\ntype: fiend\nenvironment: Forest\nac: 13\n");
  eq("...or in the empty field, several and links too", add('name: Imp\r\nenvironment:\r\nac: 13\r\n', "[[Nine Hells]]", "Forest"), 'name: Imp\r\nenvironment:\r\n  - "[[Nine Hells]]"\r\n  - Forest\r\nac: 13\r\n');
  eq("...or under the name, if the type takes more lines", add('name: Imp\ntype: "fiend\n  (devil)"\n', "Forest"), 'name: Imp\nenvironment: Forest\ntype: "fiend\n  (devil)"\n');
  eq("...unless it has one, or isn't a creature", [add("name: Imp\nenvironment: Cave", "Forest"), add("monster: Imp", "Forest"), add("name: Imp")], [null, null, null]);
  eq("a statblock with a mistake is left alone", add('name: Imp\ntype: "a": b', "Forest"), false);
  eq("text YAML would read as something else is quoted", add("name: Imp", "No"), 'name: Imp\nenvironment: "No"');
}

{
  const { load } = await import("js-yaml");
  // Arlon's: +3 proficiency, Dex 14, Con 18, Wis 13
  const arlon = { cr: 7, stats: [16, 14, 18, 12, 13, 17] };
  const flat = (value, c = arlon) => S.withBonuses(value, c).map((s) => Object.entries(s).flat().join(" ")).join();
  eq("saves and skills are worked out from CR and stats", [flat(["dex", "CON"]), flat(["perception", "Sleight of Hand x2", "stealth"])], ["dexterity 5,constitution 7", "perception 4,sleight of hand 8,stealth 5"]);
  eq("...and follow the CR", [flat(["dex"], { ...arlon, cr: "1/4" }), flat(["dex"], { ...arlon, cr: 21 })], ["dexterity 4", "dexterity 9"]);
  eq("...a number stays, in any form", [flat([{ dex: 9 }, "con"]), flat({ dex: 9 }), flat("dex, con")], ["dex 9,constitution 7", "dex 9", "dexterity 5,constitution 7"]);
  eq("...and what can't be worked out says so", [flat(["dxe"]), flat(["dex"], { cr: 7 }), flat(["dex"], { stats: arlon.stats })], ["dxe ?", "dexterity ?", "dexterity ?"]);

  eq("+n goes on top, with expertise too", [flat(["dex+1", "con + 2", "wis-1"]), flat(["stealth x2+1", "perception+1"]), flat(["dex+1"], { ...arlon, cr: 21 })], ["dexterity 6,constitution 9,wisdom 3", "stealth 9,perception 5", "dexterity 10"]);
  eq("all+n is for every save, without making it proficient", [flat(["dex", "all+1"]), flat([{ dex: 9 }, "all+1"]), S.withBonuses(["all+1"], arlon, false)], ["dexterity 6,strength 4,constitution 5,intelligence 2,wisdom 2,charisma 4", "dex 9,strength 4,constitution 5,intelligence 2,wisdom 2,charisma 4", [{ all: "?" }]]);

  const top = "name: Arlon\ncr: 7\nstats: [16, 14, 18, 12, 13, 17]\n";
  const convert = (text, field, more = {}) => {
    const c = S.convertList(top + text, field, { ...load(top + text), ...more }, (s) => load(s));
    return c && [c.source.slice(top.length), c.kept.join()];
  };
  eq("saves that fit become a list", convert("saves:\n  - dexterity: 5\n  - Con: +7\nac: 13\n", "saves"), ["saves: [dex, con]\nac: 13\n", ""]);
  eq("...others keep their number, and are told", convert("saves:\n  - dexterity: 6\n  - wisdom: 4\n# mine\nac: 13\n", "saves"), ["saves:\n  - dexterity: 6\n  - wis\n# mine\nac: 13\n", "dexterity +6, not +5 (dex+1)"]);
  eq("...and nothing changes if none fit", convert("saves:\n  - dexterity: 6\n", "saves"), ["saves:\n  - dexterity: 6\n", "dexterity +6, not +5 (dex+1)"]);
  eq("...nor in a list, or an empty field", [convert("saves: [dex]\n", "saves"), convert("saves:\n#  - strength: 0\nac: 1\n", "saves")], [["saves: [dex]\n", ""], ["saves:\n#  - strength: 0\nac: 1\n", ""]]);
  eq("skillsaves become skillprof, with expertise", convert("skillsaves:\n- athletics: 6\n- sleight_of_hand: 8\n", "skillsaves"), ["skillprof: [athletics, sleight of hand x2]\n", ""]);
  eq("...are renamed when no number fits or there's a remark", [convert("skillsaves:\n  - athletics: 7\n", "skillsaves"), convert("skillsaves:\n  - athletics: 6 # rage\n", "skillsaves"), convert("skillsaves: \nac: 1", "skillsaves")],
    [["skillprof:\n  - athletics: 7\n", "athletics +7, not +6 (athletics+1)"], ["skillprof:\n  - athletics: 6 # rage\n", ""], ["skillprof: \nac: 1", ""]]);
  eq("...and a statblock with a mistake is left alone", S.convertList('name: "a": b\nsaves:\n  - dex: 5', "saves", {}, (s) => load(s)), null);
  eq("stats can come from what it extends", S.convertLists("```statblock\nname: B\nextends: A\nsaves:\n  - dex: 5\n```\n", "saves", (own) => ({ ...arlon, ...own }), (s) => load(s)).text, "```statblock\nname: B\nextends: A\nsaves: [dex]\n```\n");
  eq("the old field name still works", S.renameSkills({ skillsaves: [1], "skillsaves+": [2], ac: 3 }), { ac: 3, skillprof: [1], "skillprof+": [2] });
}

{
  const fields = "name: New Monster\ncr: 0\ntraits:\n#  - name:\n";
  eq("a template's plain block becomes a statblock", S.markStatblock(`Text\n\`\`\`js\nname: x\ncr: 1\n\`\`\`\n\`\`\`\nname: only\n\`\`\`\n\`\`\`\n${fields}\`\`\`\nAfter`), `Text\n\`\`\`js\nname: x\ncr: 1\n\`\`\`\n\`\`\`\nname: only\n\`\`\`\n\`\`\`statblock\n${fields}\`\`\`\nAfter`);
  eq("...with Windows line ends", S.markStatblock("```\r\nname: A\r\nac: 1\r\n```\r\n"), "```statblock\r\nname: A\r\nac: 1\r\n```\r\n");
  eq("...but not if there's a statblock, no creature, or no end", [`\`\`\`\n${fields}\`\`\`\n\`\`\`statblock\nname: B\n\`\`\``, "```\nls\n```", `\`\`\`\n${fields}`, `\`\`\`\`\n\`\`\`\n${fields}\`\`\`\n\`\`\`\``].map(S.markStatblock), [null, null, null, null]);
}

{
  // The encounter builder: only the lines that have to change do.
  {
    const parse = (t) => require("js-yaml").load(t);
    const source = 'name: Kitchen\n# mine\ncreatures:\n  - 2: Goblin, 10, 15 # tough\n  # a note\n  - "Wolf, hidden"\n  - 5:Bat\nparty: LiS';
    const change = (edit, present, from = source) => { const picks = S.readPicks(from, parse); return S.writeEncounter(from, edit(picks) ?? picks, typeof present === "number" ? { present } : (present ?? {}), parse); };
    eq("an encounter that isn't changed stays as it is", change((p) => p), source);
    eq("counts change, and nothing else on the line", change((p) => { p.forEach((x) => x.count++); }), source.replace("- 2: Goblin", "- 3: Goblin").replace('"Wolf', '"2: Wolf').replace("5:Bat", "6: Bat"));
    eq("creatures are added at the end and removed", change((p) => [p[0], p[2], { name: "Mordanyss, the Worldburner", count: 1 }, { name: "Ogre", count: 3 }], 5), 'name: Kitchen\n# mine\npresent: 5\ncreatures:\n  - 2: Goblin, 10, 15 # tough\n  # a note\n  - 5:Bat\n  - 1: ["Mordanyss, the Worldburner"]\n  - 3: Ogre\nparty: LiS');
    eq("...also to an empty one", ["", "creatures:", "creatures: []\nname: X"].map((t) => change(() => [{ name: "Ogre", count: 1 }], undefined, t)), ["creatures:\n  - 1: Ogre", "creatures:\n  - 1: Ogre", "creatures:\n  - 1: Ogre\nname: X"]);
    eq("everyone's there again", change((p) => p, undefined, `present: 5\n${source}`), source);
    const away = change((p) => p, { absent: ["Ann", "Bo, the 2nd"] });
    eq("who's absent is a line of its own", away, source.replace("creatures:", 'absent: [Ann, "Bo, the 2nd"]\ncreatures:'));
    eq("...that replaces a count, or a list, and goes again", [change((p) => p, { absent: ["Cy"] }, "present: 2\ncreatures:\n  - Bat"), change((p) => p, { absent: ["Cy"] }, "absent:\n  - Ann\n  - Bo\ncreatures:\n  - Bat"), change((p) => p, {}, away)], ["absent: [Cy]\ncreatures:\n  - Bat", "absent: [Cy]\ncreatures:\n  - Bat", source]);
    eq("...read as a list or with commas", ["absent: Ann, Bo", "absent: [Ann, Bo]", "absent:"].map((t) => S.parseEncounterBlock(parse(t)).absent), [["Ann", "Bo"], ["Ann", "Bo"], undefined]);
    const fails = (f) => { try { f(); return "no"; } catch (e) { return e.message.slice(0, 18); } };
    eq("what it can't change safely is left alone", ["creatures: [Goblin]", "creatures:\n  - creature: Goblin\n    hp: 3"].map((t) => fails(() => change((p) => p, undefined, t))), ["This block's creat", "This block's creat"]);
    const block = (p, body) => [`${p}\`\`\`encounter`, ...body.split("\n").map((l) => p + l), `${p}\`\`\``].join("\n");
    const quoted = `# A\n> [!note] Hi\n${block("> ", "creatures:\n  - Bat")}\n\n${block("", "creatures:\n  - Bat")}\n`;
    eq("a block in a callout keeps its quotes", S.replaceBlock(quoted, "creatures:\n  - Bat", { from: 1, to: 5 }, "creatures:\n  - 2: Bat", "creatures:\n  - Rat"), quoted.replace("> ```encounter\n> creatures:\n>   - Bat\n> ```", "> ```encounter\n> creatures:\n>   - 2: Bat\n> ```\n>\n> ```encounter\n> creatures:\n>   - Rat\n> ```"));
    eq("...and one that changed, or can't be told apart, isn't touched", [fails(() => S.replaceBlock(quoted, "creatures:", null, "x")), fails(() => S.replaceBlock(quoted, "creatures:\n  - Bat", null, "x"))], ["The block has chan", "There are several "]);

    eq("line endings stay as they are, also where a note has both", S.replaceBlock("A\r\nB\n```encounter\r\ncreatures:\r\n```", "creatures:", null, "creatures:\n  - 1: Bat", "creatures:"), "A\r\nB\n```encounter\r\ncreatures:\r\n  - 1: Bat\r\n```\r\n\r\n```encounter\r\ncreatures:\r\n```");
    const names = new Set(['- "Strahd von Zarovich"', "bob"].map(S.nameKey));
    eq("named characters are marked by name", ["name: Strahd von Zarovich\ncr: 15", 'name: "Bob"\nnpc: false', "name: Ogre", "name: Bob\n cr: : 1"].map((t) => S.markNpc(t, names, parse)), ["name: Strahd von Zarovich\nnpc: true\ncr: 15", null, null, false]);
    eq("NPCs go by the statblock, then the tags", [[{}, ["NPC", "LiS"]], [{ npc: false }, ["NPC"]], [{ npc: true }, null], [{}, ["Creature"]], [{}, "#deity/old"]].map(([c, t]) => S.isNpc(c, t, "npc, Deity")), [true, false, true, false, true]);
    eq("a block gets a name, another, or none", [S.renameEncounter("creatures:", "Bo: 2"), S.renameEncounter("party: X\nname: A\ncreatures:", "B"), S.renameEncounter("name: A\ncreatures:", "")], ['name: "Bo: 2"\ncreatures:', "party: X\nname: B\ncreatures:", "creatures:"]);
    eq("a block is taken out, and nothing else", [S.removeBlock("A\r\n```encounter\ncreatures:\n```\n\nB", "creatures:", { from: 1, to: 1 }), fails(() => S.removeBlock("```encounter\ncreatures:\n  - Bat\n```", "creatures:", { from: 0, to: 0 }))], ["A\r\n\nB", "The block has chan"]);

    const made = S.parseBudgets("3 1 2 3 6\nminions 0 5\nsolo 7 1 2 3");
    const beast = (name, cr, cr_role, type, environment, more = {}) => S.toCandidate({ name, cr, cr_role, type, environment, ...more }, null, "");
    const all = [
      beast("Cave Troll", 5, "Brute", "Giant", "Underdark"), beast("Rot Troll", 3, "Skirmisher", "Giant", "Swamp"), beast("Troll Hexer", 2, "Controller", "Giant", "Swamp"), beast("Troll Whelp", 1, "Minion", "Giant", "Swamp"),
      beast("Knight", 3, "Soldier", "Humanoid", "Urban"), beast("Thief", 2, "Ambusher", "Humanoid (any race)", "Urban"), beast("Hermit", 2, "Support", "Humanoid", "Forest"),
      beast("Troll King Bo", 4, "Leader", "Giant", "Swamp", { npc: true }), beast("Lady Ash", 3, "Leader", "Humanoid", undefined, { npc: true }), beast("Old Wyrm", 6, "Solo", "Dragon", "Hills"),
    ];
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const ask = (picked, more = {}) => S.suggest(all, { players: 4, level: 3, target: "hard", picked: picked.map((name) => ({ name, count: 1 })), ...more }, made, new Set(), random);
    const members = (r) => [...new Set(r.options.flatMap((o) => o.add.map((a) => a.name)))].sort();
    const difficulty = (r, picked) => [...new Set(r.options.map((o) => S.rate([...picked.map((name) => ({ name, count: 1 })), ...o.add], { players: 4, level: 3 }, made, (n) => { const c = all.find((x) => x.name === n); return { cr: c.cr, cr_role: c.role }; }).difficulty))];
    const trolls = ask(["Troll King Bo"]);
    eq("suggestions around an NPC are its own kind, and as hard as asked", [trolls.options.length > 1, members(trolls).every((n) => /Troll/.test(n) && n !== "Troll King Bo"), difficulty(trolls, ["Troll King Bo"]), trolls.options[0].link], [true, true, ["Hard"], "troll"]);
    const lost = ask(["Lady Ash"]);
    eq("without anything in common nothing is slipped in", [lost.options, /goes with Lady Ash.*“Allies”/.test(lost.notes.join())], [[], true]);
    eq("...until it's said where it is, or whose side it's on", [members(ask(["Lady Ash"], { environment: "urban" })), members(ask(["Lady Ash"], { side: "Trolls" })).every((n) => /Troll/.test(n))], [["Knight", "Thief"], true]);
    const anything = Array.from({ length: 20 }, () => ask([]));
    eq("random ones never have NPCs", [anything.every((r) => r.options.length), anything.flatMap(members).some((n) => /King|Lady/.test(n)), members(ask([], { environment: "swamp" })).every((n) => /Troll/.test(n))], [true, false, true]);
    eq("...or more creatures than asked", ask([], { most: 4 }).options.every((o) => o.add.reduce((n, a) => n + a.count, 0) <= 4), true);
    eq("it says so if something is above the cap, or enough already", [ask(["Old Wyrm", "Cave Troll"]).notes[0], S.suggest([...all, beast("Titan", 9, "Brute", "Giant")], { players: 4, level: 3, target: "hard", picked: [{ name: "Titan", count: 1 }] }, made).notes[0]], ["What's picked is Hard or more already.", "Titan is CR 9, above the cap of 6 for level 3."]);
  }

  // Characters' levels.
  {
    eq("a class says the level", ["Bard 9", "Rogue 4/Paladin 5", "Fighter (Battle Master) 3 / Wizard 2", ["Druid 1", "Monk 2"], "Bard", "", null, 7, "Fighter 15/Bard 15", "Wizard 5 (2014)"].map(S.classLevel), [9, 9, 5, 3, undefined, undefined, undefined, undefined, undefined, 5]);
    const note = (path, level, aliases = []) => ({ path, name: path.split("/").pop(), aliases, className: "", level });
    const notes = [note("PCs/Berald Barclay", 9), note("PCs/Valco Stone", 9, ["Shadow"]), note("Old/Valco Stone", 3), note("PCs/Annabel", 4)];
    const found = (name, chosen) => { const n = S.noteFor({ name, note: chosen }, notes); return n?.path ?? n; };
    eq("a character's note goes by name, alias or first name", ["berald barclay", "Berald", "Shadow", "Ann", "Nobody", ""].map((n) => found(n)), ["PCs/Berald Barclay", "PCs/Berald Barclay", "PCs/Valco Stone", undefined, undefined, undefined]);
    eq("...several take a choice, which is dropped if it's gone", [found("Valco"), found("Valco", "Old/Valco Stone"), found("Berald", "Gone")], ["several", "Old/Valco Stone", "PCs/Berald Barclay"]);
    eq("...unless only one of them has a level", S.noteFor({ name: "Bo" }, [note("Old/Bo", undefined), note("PCs/Bo", 5)])?.path, "PCs/Bo");
    eq("a character is tagged as one", [["Character", "LiS"], "#character", "LiS, Character/Old", ["Characters"], undefined, [null, 3]].map(S.isCharacter), [true, true, true, false, false, false]);
    const level = (n) => ({ A: 9, B: 9, C: 16, D: undefined })[n];
    const crew = (members, who = {}, own) => { const c = S.crew({ members, level: own }, who, level); return [c.players, c.level, c.without.join()]; };
    eq("a party's level is the average of who's there", [crew(["A", "B", "C"]), crew(["A", "B", "C"], { absent: ["c"] }), crew(["A", "B", "C"], { present: 2 }), crew(["A", "D"]), crew(["A", "D"], {}, 5), crew([], {}, 5), crew(["A"], { absent: ["A"] })], [[3, 11, ""], [2, 9, ""], [2, 11, ""], [2, undefined, "D"], [2, 7, "D"], [0, 5, ""], [0, undefined, ""]]);
    eq("someone leaves and comes back", [S.attend({ present: 3 }, "A", false), S.attend({ absent: ["a", "Z"] }, "A", true), S.attend({ absent: ["A"] }, "A", true)], [{ absent: ["A"] }, { absent: ["Z"] }, {}]);
  }

  // Made-up budgets: for 4 at level 3 that's easy 4, standard 8, hard 12, cap 6.
  const text = "# mine\n3 1 2 3 6\nminions 4 10 # big ones\nminions 0 5\nsolo 5 1 2 3\nsolo 7 0 1 2\n";
  const budgets = S.parseBudgets(text);
  eq("encounter budgets are read, in order", [budgets.levels.get(3), budgets.minions.map((m) => m.count), budgets.solo.length], [{ easy: 1, standard: 2, hard: 3, cap: 6 }, [5, 10], 2]);
  eq("...and a wrong line is named; none is null", [S.parseBudgets("3 1 2 3 6\n4 1 2 x 6"), S.parseBudgets("3 1 2 3"), S.parseBudgets("# no\n\n"), S.parseBudgets(S.BUDGET_HELP)], ['Line 2 isn\'t right: "4 1 2 x 6"', 'Line 1 isn\'t right: "3 1 2 3"', null, null]);
  const beasts = { Ogre: { cr: 2 }, Rat: { cr: "1/2", cr_role: "Minion" }, Giant: { cr: 5, cr_role: "Brute Minion" }, Dragon: { cr: 6, cr_role: "Solo" }, Wyrm: { cr: 9 }, Odd: { cr: "" }, Drake: { cr: 3, cr_role: "Solo" } };
  const rate = (list, players = 4, level = 3) => { const x = S.rate(S.parseEncounterBlock({ creatures: list }).creatures, { players, level }, budgets, (n) => beasts[n] ?? null); return x && [x.difficulty, x.spent, x.hint, x.warnings.length, x.unknown.join()]; };
  eq("CRs add up to a difficulty", ["1", "2", "3", "4", "5", "6", "7"].map((n) => rate([`${n}: Ogre`]).slice(0, 2).join(" ")), ["Trivial 2", "Easy 4", "Standard 6", "Standard 8", "Hard 10", "Hard 12", "Extreme 14"]);
  eq("...with what's left, or over", [rate(["4: Ogre"])[2], rate(["5: Ogre"])[2], rate(["6: Ogre"])[2], rate(["7: Ogre"])[2]], ["4 left to Hard", "2 CR left", "", "2 over Hard"]);
  eq("several minions count as one, by their CR", [rate(["10: Rat"])[1], rate(["10: Giant"])[1], rate(["3: Rat"])[1]], [1, 5, 0.3]);
  eq("allies don't count; unknown ones are named", rate(["4: Ogre", "2: Ogre, ally", "Odd", "Nobody"]), ["Standard", 8, "4 left to Hard", 0, "Odd,Nobody"]);
  eq("a solo alone goes by the cap", [rate(["Dragon"]), rate(["Drake"]), rate(["Drake"], 6), rate(["Dragon"], 9)], [["Hard", 6, "", 0, ""], ["Easy", 3, "Hard is a solo of CR 5 to 6", 0, ""], ["Trivial", 3, "Hard is a solo of CR 6", 0, ""], ["Hard", 6, "", 0, ""]]);
  eq("company doesn't make a solo easier, nor does a second one go unnoticed", [rate(["Dragon", "Rat"]).slice(0, 4), rate(["Dragon", "Nobody"])[0], rate(["2: Drake"])[3]], [["Hard", 6.1, "5.9 CR left", 1], "Hard", 1]);
  const full = (list, players = 4) => S.rate(S.parseEncounterBlock({ creatures: list }).creatures, { players, level: 3 }, budgets, (n) => ({ ...beasts, Mage: { cr: 1, cr_role: "Controller" }, Chief: { cr: 1, cr_role: "Leader" }, Priest: { cr: 1, cr_role: "Support" } })[n] ?? null);
  eq("above the cap is told apart, and isn't called easy", [full(["Wyrm"]).overCap, full(["Wyrm"]).warnings, full(["Ogre"]).overCap], [true, ["Wyrm is CR 9, above the cap of 6 for level 3"], false]);
  eq("warnings: too many of a kind, or of everything", [["13: Ogre"], ["21: Rat"], ["Chief", "Priest"], ["3: Mage"], ["2: Mage", "Chief", "20: Rat"]].map((l) => full(l).warnings.length), [1, 1, 1, 1, 0]);
  eq("one creature alone, only if it would count for something", [full(["Dragon"]).warnings.length, full(["Ogre"]).warnings.length, S.rate([{ name: "Ogre", count: 1 }], { players: 2, level: 3 }, budgets, () => ({ cr: 4 })).warnings.length], [0, 0, 1]);
  eq("no row for the level, or no players", [rate(["Ogre"], 4, 9), rate(["Ogre"], 0)], [null, null]);
}

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
