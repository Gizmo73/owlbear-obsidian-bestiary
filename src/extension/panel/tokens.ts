// Which image each character and creature has: shown in the panel, chosen, changed or cleared there.
// Nobody needs one: on the map they get a plain token, which takes the image once it's chosen.

import type { TokenArt } from "../../shared/protocol";
import { matchPicks } from "../../shared/party";
import { pickImages, plainText, toArt } from "../assets";
import { esc } from "../common";
import { dressPlaceholders, placeholderFor, type Target } from "../placeholder";
import { channel } from "./bus";
import { bestiarySearch } from "./encounters";
import { section } from "./section";
import { render, ui } from "./store";

/** Images by name: the vault's, then what was chosen here since (null: cleared). */
export function artOf(kind: Target["kind"]): Record<string, TokenArt | null> {
  return { ...(kind === "pc" ? ui.parties?.art : ui.encounters?.art), ...ui.chosen[kind] };
}

const artFor = (t: Target): TokenArt | null => artOf(t.kind)[t.name] ?? null;

/** A creature by its bestiary name, which is what its image is saved under. */
export const creatureTarget = (name: string): Target => ({ kind: "creature", name: bestiarySearch()?.find(name)?.name ?? name });
export const pcTarget = (name: string): Target => ({ kind: "pc", name });

/** Keep these images (or with null, forget them), here and in the vault. */
export function remember(kind: Target["kind"], art: Record<string, TokenArt | null>) {
  if (!Object.keys(art).length) return;
  Object.assign(ui.chosen[kind], art);
  channel.post({ type: kind === "pc" ? "save-art" : "save-creature-art", art });
}

function say(kind: Target["kind"], text: string) {
  if (kind === "pc") ui.partyNotice = text;
  else ui.encounterNotice = text;
}

async function setArt(changes: { target: Target; art: TokenArt | null }[]) {
  for (const kind of ["pc", "creature"] as const) {
    remember(kind, Object.fromEntries(changes.filter((c) => c.target.kind === kind).map((c) => [c.target.name, c.art])));
  }
  await dressTokens();
  render();
}

/** Plain tokens on the map get their image, once there is one. */
export async function dressTokens() {
  if (!ui.sceneLoaded) return;
  try {
    await dressPlaceholders(ui.items, (target) => {
      const art = artFor(target);
      return art && { art, squares: target.kind === "creature" ? (bestiarySearch()?.find(target.name)?.size ?? 1) : 1 };
    });
  } catch (err) {
    console.warn("[obsidian-bestiary] couldn't change a token's image", err);
  }
}

const pickerFailed = (error: string, what: string) =>
  `Owlbear's token picker didn't open (${error}). Drag ${what} onto the map from your library and link it (right-click → Statblock & HP): the next Insert remembers its image.`;

async function choose(target: Target) {
  say(target.kind, "");
  const { picks, error } = await pickImages(target.name, false, `Choose the token for ${target.name}`);
  if (error) say(target.kind, pickerFailed(error, target.name));
  if (picks[0]) await setArt([{ target, art: toArt(picks[0]) }]);
  else render();
}

/** Several images in one go, given out by file name. Ones that match nobody wait in the list to be handed out. */
async function chooseSeveral(list: string, targets: Target[]) {
  if (!targets.length) return;
  const names = targets.map((t) => t.name);
  say(targets[0].kind, "");
  ui.spare = null;
  const { picks, error } = await pickImages("", true, `Choose the tokens for ${names.join(", ")}`);
  if (error) say(targets[0].kind, pickerFailed(error, names.join(", ")));
  const { matched, unmatched } = matchPicks(
    picks.map((p) => ({ name: p.name, label: plainText(p.text) })),
    names,
  );
  if (unmatched.length) ui.spare = { list, art: unmatched.map((i) => toArt(picks[i])) };
  await setArt(targets.flatMap((target) => (matched.has(target.name) ? [{ target, art: toArt(picks[matched.get(target.name)!]) }] : [])));
}

// ------------------------------------------------------------ HTML

const image = (art: TokenArt | null) => (art ? `<img src="${esc(art.image.url)}" alt="">` : "?");

/** One row: the image, who it's for (`label` is HTML), and buttons to change or clear it. */
export function tokenRow(target: Target, label: string): string {
  const art = artFor(target);
  const name = esc(target.name);
  return `<div class="tok" data-kind="${target.kind}" data-name="${name}">
      <button class="thumb tok-pick ${art ? "" : "none"}" type="button" title="${art ? `${name}'s token: ${esc(art.name)}` : `No image yet: ${name} gets a plain token`}">${image(art)}</button>
      <span class="tok-name">${label}</span>
      <button class="tok-pick" type="button" title="Choose ${name}'s token">${art ? "Change" : "Choose"}</button>
      ${art ? `<button class="icon tok-clear" type="button" title="Forget this image: ${name} gets a plain token" aria-label="Forget ${name}'s image">✕</button>` : `<span class="icon-spacer"></span>`}
    </div>`;
}

/** Picked images that matched nobody, each with a menu to say whose it is. */
function spareHtml(list: string, targets: Target[]): string {
  if (ui.spare?.list !== list) return "";
  const options = targets
    .map((t, i) => ({ t, i, blank: !artFor(t) }))
    .sort((a, b) => Number(b.blank) - Number(a.blank))
    .map(({ t, i, blank }) => `<option value="${i}">${esc(t.name)}${blank ? " (no image)" : ""}</option>`);
  const row = (art: TokenArt, n: number) => `<div class="tok spare">
      <span class="thumb">${image(art)}</span>
      <span class="tok-name" title="${esc(art.name)}">${esc(art.name)}</span>
      <select class="spare-for" data-spare="${n}" aria-label="Whose token is ${esc(art.name)}?"><option value="">Give to…</option>${options.join("")}</select>
      <button class="icon spare-drop" data-spare="${n}" type="button" title="Leave this one out" aria-label="Leave ${esc(art.name)} out">✕</button>
    </div>`;
  return `<div class="help">These names matched nobody. Whose are they?</div>` + ui.spare.art.map(row).join("");
}

/** Rows for `targets`, with a button to pick several at once. `label` gives a row's text as HTML. */
export function tokenList(list: string, targets: Target[], label: (t: Target) => string = (t) => esc(t.name)): string {
  return `<div class="toks" data-list="${list}">${targets.map((t) => tokenRow(t, label(t))).join("")}${spareHtml(list, targets)}</div>`;
}

export const severalButton = (list: string, enabled = true) =>
  `<button class="tok-several" data-for="${list}" type="button" title="Pick several images together: each goes to whoever its file is named after" ${enabled ? "" : "disabled"}>Pick several</button>`;

const unique = (targets: Target[]) => [...new Map(targets.map((t) => [`${t.kind}:${t.name}`, t])).values()];

/** Theatre: everyone who would move to the map. Map: whoever stands there as a plain token. */
export function tokensHtml(): string {
  const theatre = ui.theatre.active;
  const targets = unique(
    theatre ? [...ui.theatre.pcs.map(pcTarget), ...ui.theatre.combatants.map((c) => creatureTarget(c.creature))] : ui.items.flatMap((i) => placeholderFor(i) ?? []),
  );
  if (!targets.length) return "";
  const body = (help: string) =>
    `<p class="help">${help}</p>${tokenList("tokens", targets)}${targets.length > 1 ? `<div class="bar">${severalButton("tokens")}</div>` : ""}`;
  if (!theatre) return section("plain-tokens", "Plain tokens", targets.map((t) => t.name).join(", "), body("On the map without an image. Choose one and it's swapped in; HP and initiative stay."));
  const blank = targets.filter((t) => !artFor(t)).length;
  return section("tokens", "Tokens for the map", blank ? `${blank} without an image` : "all chosen", body("Used by Move to the map. Anyone without an image gets a plain token."));
}

// ------------------------------------------------------------ clicks

const targetOf = (row: HTMLElement): Target => ({ kind: row.dataset.kind as Target["kind"], name: row.dataset.name! });

/** The targets shown in a list; in the party's, only those ticked. */
function shownTargets(list: string, tickedOnly: boolean): Target[] {
  const rows = [...document.querySelectorAll<HTMLElement>(`.toks[data-list="${list}"] .tok[data-name]`)];
  return rows.filter((r) => !tickedOnly || (r.querySelector<HTMLInputElement>("input.pick-member")?.checked ?? true)).map(targetOf);
}

export function wireTokens(scope: ParentNode) {
  scope.querySelectorAll<HTMLElement>(".tok[data-name]").forEach((row) => {
    row.querySelectorAll(".tok-pick").forEach((b) => b.addEventListener("click", () => void choose(targetOf(row))));
    row.querySelector(".tok-clear")?.addEventListener("click", () => void setArt([{ target: targetOf(row), art: null }]));
  });
  scope.querySelectorAll<HTMLElement>(".tok-several").forEach((b) =>
    b.addEventListener("click", () => void chooseSeveral(b.dataset.for!, shownTargets(b.dataset.for!, true))),
  );
  const drop = (n: number) => {
    const left = ui.spare!.art.filter((_, i) => i !== n);
    ui.spare = left.length ? { ...ui.spare!, art: left } : null;
  };
  scope.querySelectorAll<HTMLSelectElement>(".spare-for").forEach((menu) =>
    menu.addEventListener("change", () => {
      const n = Number(menu.dataset.spare);
      const art = ui.spare?.art[n];
      const target = shownTargets(ui.spare?.list ?? "", false)[Number(menu.value)];
      if (!menu.value || !art || !target) return;
      drop(n);
      void setArt([{ target, art }]);
    }),
  );
  scope.querySelectorAll<HTMLElement>(".spare-drop").forEach((b) =>
    b.addEventListener("click", () => {
      drop(Number(b.dataset.spare));
      render();
    }),
  );
}
