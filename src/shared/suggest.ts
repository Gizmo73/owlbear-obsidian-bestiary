// Suggests what else goes in an encounter: creatures that belong with those already picked, up to a budget.
// With nothing picked it starts from a creature at random. What belongs together is told by a shared word
// in the name or type ("Rot Troll", "Humanoid (orc)"), then by type and environment.

import { crNumber, isBlank } from "./creature";
import { cost, type Budgets } from "./difficulty";
import { environments } from "./environment";
import { isNpc } from "./npc";

export interface Candidate {
  name: string;
  /** null: none, so it can't be suggested or counted. */
  cr: number | null;
  /** In lower case, like the type. */
  role: string;
  type: string;
  words: string[];
  environment: string[];
  npc: boolean;
}

export type Target = "easy" | "standard" | "hard";

export interface Wishes {
  players: number;
  level: number;
  target: Target;
  picked: { name: string; count: number }[];
  /** "hobgoblin": whose side what's picked is on. */
  side?: string;
  environment?: string;
  type?: string;
  /** At most this many creatures, with those picked. */
  most?: number;
}

export interface Option {
  title: string;
  /** Besides what's picked. */
  add: { name: string; count: number }[];
  /** What they have in common. */
  link: string;
}

// ------------------------------------------------------------ what belongs together

/** Words that say what a creature does or how big it is, not what it is. */
const COMMON = new Set(
  ("of the and a an von van de with swarm little dire lesser greater elder adult young ancient high old big huge tiny giant " +
    "master lord lady king queen prince princess count baron captain chief leader commander warlord warrior guard guardian knight " +
    "soldier mage wizard priest priestess shaman sorcerer warlock champion scout archer assassin spy servant spawn avatar spirit " +
    "statue animated awakened undead war blood death storm fire ice shadow stone iron black white red blue green gold silver dotmm variant ua").split(" "),
);
const stem = (word: string) => (word.length > 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);
const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}'’]+/u).filter((w) => w.length > 2).map(stem);
const asText = (value: unknown) => (isBlank(value) || typeof value === "object" ? "" : String(value));

/** `path` is its note's; the environment is only read from the statblock. */
export function toCandidate(creature: Record<string, unknown>, tags: unknown, npcTags: string): Candidate {
  const [, type, more] = /^\s*([^(,]*)(.*)$/s.exec(asText(creature.type))!;
  const name = asText(creature.name).trim();
  const kind = type.trim().toLowerCase();
  const words = [...wordsOf(name).filter((w) => !COMMON.has(w)), ...wordsOf(`${more} ${asText(creature.subtype)}`)];
  return {
    name,
    cr: /^\s*\d/.test(asText(creature.cr)) ? crNumber(creature.cr) : null,
    role: asText(creature.cr_role).trim().toLowerCase(),
    type: kind,
    words: [...new Set(words)].filter((w) => w !== "any" && w !== "race"),
    environment: environments(creature.environment).map((e) => e.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").toLowerCase()),
    npc: isNpc(creature, tags, npcTags),
  };
}

/** How much sharing a type says by itself: skeletons and ghouls go together, a knight and a thief needn't. */
const BY_TYPE: Record<string, number> = { humanoid: 0.15, monstrosity: 0.15, beast: 0.25 };
const RELATED = 0.3;

interface Family {
  /** The word it's by; empty if it has none in common with others. */
  word: string;
  type: string;
}

class Kinship {
  private readonly families = new Map<Candidate, Family>();
  constructor(
    all: Candidate[],
    private readonly side: string,
    /** Where it's to take place, if that was chosen. */
    private readonly place: string,
  ) {
    const uses = new Map<string, number>();
    for (const c of all) for (const w of c.words) uses.set(`${c.type}|${w}`, (uses.get(`${c.type}|${w}`) ?? 0) + 1);
    for (const c of all) {
      const often = (w: string) => uses.get(`${c.type}|${w}`) ?? 0;
      const word = [...c.words].sort((a, b) => often(b) - often(a))[0];
      this.families.set(c, { type: c.type, word: word && often(word) > 1 ? word : "" });
    }
  }
  family(c: Candidate): string {
    const { word, type } = this.families.get(c)!;
    return word ? `${type}|${word}` : `|${c.name}`;
  }
  onSide = (c: Candidate) => !this.side || c.words.includes(this.side) || c.type === this.side || wordsOf(c.name).includes(this.side);

  /** 0 (nothing in common) to 1 (the same kind). */
  between(a: Candidate, b: Candidate): number {
    if (this.side && this.onSide(b)) return 1;
    if (a === b || this.family(a) === this.family(b)) return 1;
    const shares = a.words.some((w) => b.words.includes(w));
    if (a.type !== b.type) return shares ? 0.5 : 0;
    const near = this.place ? b.environment.includes(this.place) : !a.environment.length || !b.environment.length ? null : a.environment.some((e) => b.environment.includes(e));
    if (shares) return near === false ? 0.6 : 0.8;
    const loose = BY_TYPE[a.type] ?? 0.55;
    return near === null ? loose : near ? loose + 0.2 : loose * 0.15;
  }

  /** "troll", or "humanoid, underdark" for those only that alike. */
  link(anchor: Candidate, others: Candidate[]): string {
    if (this.side) return this.side;
    const parts = new Set<string>();
    for (const o of others) {
      if (o === anchor) continue;
      const own = this.families.get(anchor)!.word;
      const word = own && o.words.includes(own) ? own : anchor.words.find((w) => o.words.includes(w));
      if (word) parts.add(word);
      else for (const p of [o.type, ...anchor.environment.filter((e) => o.environment.includes(e)).slice(0, 2)]) if (p) parts.add(p);
    }
    return [...parts].join(", ");
  }
}

// ------------------------------------------------------------ putting one together

interface Item {
  c: Candidate;
  n: number;
  picked?: boolean;
}
type Shape = "boss" | "squad" | "pack";
const TITLES: Record<Shape, string> = { boss: "Boss and followers", squad: "Mixed group", pack: "One kind" };
const FRONT = /brute|soldier|skirmisher|minion/;
const BACK = /artillery|controller|support|leader|ambusher/;
const HELPER = /leader|support/;
/** On the characters' side, or fought alone. */
const NOT_SUGGESTED = /solo|companion|retainer/;
const TRIES = 2500;

const isMinion = (c: Candidate) => /minion/.test(c.role);
const total = (items: Item[], of: (c: Candidate) => boolean = () => true) => items.reduce((n, x) => n + (of(x.c) ? x.n : 0), 0);
const text = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Up to three encounters, or four with nothing picked. `notes` say what stands in the way.
 * `seen`: creatures suggested before, to come up with others.
 */
export function suggest(all: Candidate[], wishes: Wishes, budgets: Budgets, seen = new Set<string>(), random: () => number = Math.random): { notes: string[]; options: Option[] } {
  const { players, level, target } = wishes;
  const row = budgets.levels.get(level);
  if (!row || !players) return { notes: ["Fill in the party and its level first."], options: [] };
  const notes: string[] = [];
  const side = stem((wishes.side ?? "").trim().toLowerCase());
  const environment = (wishes.environment ?? "").toLowerCase();
  const kin = new Kinship(all, side, environment);
  const price = (c: Candidate, n: number) => cost(c.cr ?? 0, isMinion(c), budgets) * n;
  const group = (c: Candidate) => (isMinion(c) && c.cr ? Math.round(1 / cost(1, true, budgets, c.cr)) : 1);
  const spend = (items: Item[]) => items.reduce((sum, x) => sum + price(x.c, x.n), 0);

  const budget = row[target] * players;
  const nearer = { easy: row.easy, standard: (row.easy + row.standard) / 2, hard: (row.standard + row.hard) / 2 }[target] * players;
  const least = Math.max(0.85 * budget, nearer);

  const picked: Item[] = [];
  for (const { name, count } of wishes.picked) {
    const c = all.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!c) continue;
    picked.push({ c, n: count, picked: true });
  }
  if (wishes.picked.length && !picked.length) return { notes: ["None of these creatures are in the bestiary, so there's nothing to go by."], options: [] };
  const over = picked.find((x) => (x.c.cr ?? 0) > row.cap);
  if (over) {
    const from = [...budgets.levels].filter(([, r]) => r.cap >= over.c.cr!).map(([l]) => l).sort((a, b) => a - b)[0];
    return { notes: [`${over.c.name} is CR ${text(over.c.cr!)}, above the cap of ${text(row.cap)} for level ${level}.${from ? ` It fits from level ${from}.` : ""}`], options: [] };
  }
  const already = spend(picked);
  const Target = target[0].toUpperCase() + target.slice(1);
  if (already >= least) return { notes: [`What's picked is ${Target} or more already.`], options: [] };
  const solo = picked.find((x) => /solo/.test(x.c.role));
  if (solo) notes.push(`${solo.c.name} is a Solo, meant to be fought on its own.`);

  const strong = level / 5 - 0.01;
  const mostStanding = Math.max(2 * players, total(picked, (c) => !isMinion(c)));
  const mostMinions = Math.max(level > 10 ? 30 : 20, total(picked, isMinion));
  const most = wishes.most || Infinity;
  const pool = all.filter(
    (c) =>
      c.cr !== null && c.cr > 0 && c.cr <= row.cap && c.cr >= strong && !c.npc && !NOT_SUGGESTED.test(c.role) &&
      (!environment || c.environment.includes(environment)) &&
      (!wishes.type || c.type === wishes.type.toLowerCase()) &&
      kin.onSide(c),
  );
  if (side && !pool.length) notes.push(`No creature of a fitting CR has “${wishes.side!.trim()}” in its name or type.`);

  const roleLimit = (role: RegExp, limit: number) => Math.max(limit, total(picked, (c) => !isMinion(c) && role.test(c.role)));
  const helpers = roleLimit(HELPER, 1);
  const controllers = roleLimit(/controller/, 2);

  /** How good it is; -Infinity if it won't do. */
  function score(items: Item[], shape: Shape, anchor: Candidate): number {
    const minions = total(items, isMinion);
    const standing = total(items) - minions;
    const kinds = new Set(items.map((x) => x.c)).size;
    const sum = spend(items);
    if (sum > budget + 1e-9 || sum < least - 1e-9 || standing > mostStanding || minions > mostMinions || standing + minions > most) return -Infinity;
    if (total(items, (c) => !isMinion(c) && HELPER.test(c.role)) > helpers) return -Infinity;
    if (total(items, (c) => !isMinion(c) && /controller/.test(c.role)) > controllers) return -Infinity;
    const others = items.filter((x) => !x.picked);
    // One other kind at most joins them.
    if (!side && new Set(others.map((x) => kin.family(x.c)).filter((f) => f !== kin.family(anchor))).size > 1) return -Infinity;

    let s = sum / budget;
    s += (4 * others.reduce((t, x) => t + kin.between(anchor, x.c), 0)) / Math.max(1, others.length);
    const front = items.some((x) => FRONT.test(x.c.role));
    if (front && items.some((x) => BACK.test(x.c.role))) s += 1;
    if (!front) s -= 2;
    s -= Math.max(0, standing - players * 1.3) * 0.35;
    if (standing + minions / 4 < players * 0.4) s -= 1.2;
    s -= Math.max(0, kinds - 3) * 0.8;
    s -= others.filter((x) => seen.has(x.c.name)).length * 0.8;
    const top = items.filter((x) => !isMinion(x.c)).sort((a, b) => (b.c.cr ?? 0) - (a.c.cr ?? 0));
    if (shape !== "pack" && kinds < 2) return -Infinity;
    if (shape === "boss") {
      if (!top.length) return -Infinity;
      if (top[0].n > 1) s -= 2;
      if (top[1] && top[1].c.cr! > top[0].c.cr! * 0.7) s -= 1;
      if (top[0].c.cr! < level * 0.6) s -= 1.5;
      if (minions) s += 1;
      if (HELPER.test(top[0].c.role)) s += 0.7;
    } else if (shape === "squad") {
      if (kinds < 3) s -= 2;
      s += 0.6 * Math.min(4, new Set(items.map((x) => x.c.role)).size);
    } else {
      if (new Set(others.map((x) => x.c)).size > 1) return -Infinity;
    }
    return s;
  }

  const done: string[] = [];
  const keyOf = (items: Item[]) => [...new Set(items.filter((x) => !x.picked).map((x) => x.c.name))].sort().join();

  function build(anchor: Candidate, shape: Shape): { items: Item[]; score: number } | null {
    const related = pool.map((c) => ({ c, w: kin.between(anchor, c) })).filter((x) => x.w >= RELATED && !(x.c === anchor && (anchor.npc || picked.length === 0)));
    const own = kin.family(anchor);
    const close = related.filter((x) => side || kin.family(x.c) === own);
    const families = [...new Set(related.map((x) => kin.family(x.c)))].filter((f) => f !== own);
    let best: { items: Item[]; score: number } | null = null;
    // Its own kind first; a second one only if that can't fill the budget without a crowd.
    for (const choices of [() => close, () => {
      const other = families[Math.floor(random() * families.length)];
      return related.filter((x) => kin.family(x.c) === own || kin.family(x.c) === other);
    }]) {
      for (let i = 0; i < TRIES; i++) {
        const from = choices();
        const items: Item[] = picked.length ? picked.map((x) => ({ ...x })) : [{ c: anchor, n: group(anchor) }];
        const kinds = shape === "pack" ? 1 : shape === "squad" ? 2 + Math.floor(random() * 2) : 1 + Math.floor(random() * 2);
        const sum = from.reduce((t, x) => t + x.w * x.w, 0);
        for (let k = 0; k < kinds && from.length; k++) {
          let r = random() * sum;
          const { c } = from.find((x) => (r -= x.w * x.w) <= 0) ?? from[0];
          if (!items.some((x) => x.c === c && !x.picked)) items.push({ c, n: group(c) });
        }
        // Then more of them, until the budget is spent.
        for (;;) {
          const left = budget - spend(items) + 1e-9;
          const more = items.filter((x, n) => !x.picked && !HELPER.test(x.c.role) && !(shape === "boss" && !picked.length && !n) && price(x.c, group(x.c)) <= left);
          if (!more.length) break;
          const x = more[Math.floor(random() * more.length)];
          x.n += group(x.c);
        }
        if (done.includes(keyOf(items))) continue;
        const s = score(items, shape, anchor);
        if (s > (best?.score ?? -Infinity)) best = { items, score: s };
      }
      if (best && total(best.items, (c) => !isMinion(c)) <= 1.5 * players) break;
      if (!families.length) break;
    }
    if (best) done.push(keyOf(best.items));
    return best;
  }

  const options: Option[] = [];
  const offer = (title: string, items: Item[], anchor: Candidate) => {
    const add = new Map<string, number>();
    for (const x of items) if (!x.picked) add.set(x.c.name, (add.get(x.c.name) ?? 0) + x.n);
    options.push({ title, add: [...add].map(([name, count]) => ({ name, count })), link: kin.link(anchor, items.filter((x) => !x.picked).map((x) => x.c)) });
  };
  const shapes = Object.keys(TITLES) as Shape[];

  if (picked.length) {
    // Around the strongest of them; where the encounter is says where a creature without an environment is.
    const strongest = [...picked].sort((a, b) => (b.c.cr ?? -1) - (a.c.cr ?? -1))[0].c;
    for (const shape of shapes) {
      const found = build(strongest, shape);
      if (found) offer(TITLES[shape], found.items, strongest);
    }
    if (!options.length) {
      const related = pool.filter((c) => kin.between(strongest, c) >= RELATED && c !== strongest).length;
      notes.push(
        `Nothing fits: ${related ? `the ${related} creature${related === 1 ? "" : "s"} that go with ${strongest.name} don't add up to ${Target} for this party` : `no creature of a fitting CR goes with ${strongest.name}`}. ` +
          `${side ? "Try another word" : "Type a kind of creature under “Allies”"}${environment ? ", another environment" : strongest.environment.length ? "" : ", choose an environment"} or a lower difficulty.`,
      );
    }
    return { notes, options };
  }

  // Nothing picked: a solo creature, then a different kind for each shape.
  const band = budgets.solo.find((b) => players <= b.players) ?? budgets.solo.at(-1);
  if (band) {
    const range = { hard: [-1, band.hard], standard: [band.hard, band.standard], easy: [band.standard, band.easy] }[target];
    const solos = all.filter(
      (c) =>
        /solo/.test(c.role) && !c.npc && c.cr !== null && row.cap - c.cr > range[0] && row.cap - c.cr <= range[1] && c.cr <= row.cap &&
        (!environment || c.environment.includes(environment)) && (!wishes.type || c.type === wishes.type.toLowerCase()) && kin.onSide(c),
    );
    const fresh = solos.filter((c) => !seen.has(c.name));
    const from = fresh.length ? fresh : solos;
    if (from.length) options.push({ title: "Solo", add: [{ name: from[Math.floor(random() * from.length)].name, count: 1 }], link: "" });
  }
  const used = new Set<string>();
  const heads = pool.filter((c) => c.cr! >= level * 0.3 && !isMinion(c));
  for (const shape of shapes) {
    let best: { items: Item[]; score: number; head: Candidate } | null = null;
    for (let i = 0; i < 6 && (best?.score ?? 0) < 5; i++) {
      const byFamily = new Map<string, Candidate[]>();
      for (const c of heads) if (!used.has(kin.family(c)) && (i > 3 || !seen.has(c.name))) byFamily.set(kin.family(c), [...(byFamily.get(kin.family(c)) ?? []), c]);
      if (!byFamily.size) continue;
      // A kind there are many of comes up more often, but not that much more.
      const weights = [...byFamily.values()].map((f) => Math.sqrt(f.length));
      let r = random() * weights.reduce((a, b) => a + b, 0);
      const members = [...byFamily.values()][Math.max(0, weights.findIndex((x) => (r -= x) <= 0))];
      const head = members[Math.floor(random() * members.length)];
      const found = build(head, shape);
      if (found && found.score > (best?.score ?? -Infinity)) best = { ...found, head };
    }
    if (!best) continue;
    for (const x of best.items) used.add(kin.family(x.c));
    offer(TITLES[shape], best.items, best.head);
  }
  if (!options.length) notes.push(`Nothing in the bestiary adds up to ${Target} for this party${environment || wishes.type || side ? " with these choices" : ""}.`);
  return { notes, options };
}
