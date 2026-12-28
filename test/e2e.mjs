// End-to-end check without real Owlbear or Obsidian:
// - the real bridge server (src/plugin/server.ts) answers like the plugin, from a fixture bestiary;
// - headless Chromium loads a fake Owlbear host that speaks the SDK protocol and
//   iframes the built extension pages from docs/ (as GitHub Pages would serve them).
// Run: npm run build && node test/e2e.mjs   (screenshots go to test/.tmp/)
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "test", ".tmp");
await mkdir(tmp, { recursive: true });

await build({
  stdin: {
    contents: `export * from "../src/plugin/server.ts"; export * from "../src/shared/bestiary.ts";
export * from "../src/shared/protocol.ts"; export * from "../src/shared/names.ts";`,
    resolveDir: join(root, "test"),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: join(tmp, "e2e-harness.cjs"),
  external: ["bufferutil", "utf-8-validate"],
  logLevel: "warning",
});
const H = require(join(tmp, "e2e-harness.cjs"));

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!ok) failures++;
};

// ------------------------------------------------------------ fake plugin
const fixtures = [
  { name: "Goblin", hp: 7, ac: 15, stats: [8, 14, 10, 10, 8, 8], cr: "1/4", hit_dice: "2d6" },
  { name: "Goblin Boss", hp: "21 (6d6)", ac: "17 (chain shirt)", stats: [10, 14, 10, 10, 8, 10], cr: 1 },
  { name: "Hobgoblin", hp: 11, ac: 18, stats: [13, 12, 12, 10, 10, 9], cr: 0.5, size: "Large" },
  { name: "Kuo-Toa", hp: 18, ac: 13, stats: [13, 10, 11, 11, 10, 8], cr: 0.25 },
  { name: "Kuo-Toa Whip", hp: 65, ac: 11, stats: [14, 10, 14, 12, 14, 11], cr: 1 },
  { name: "Adult Red Dragon", hp: 256, ac: 19, stats: [27, 10, 25, 16, 13, 21], cr: 17 },
];
let entries = fixtures.map(H.toEntry);
let version = H.indexVersion(entries);
const shown = [];
const byKey = () => new Map(entries.map((e) => [H.matchKey(e.name), e.name]));
let ownParties = [];
let tokenArt = {};
let creatureArt = {};
let staged = [
  {
    id: "block:Castle Never.md::Foyer Gargoyles",
    name: "Foyer Gargoyles",
    from: "Castle Never",
    creatures: [{ name: "Goblin", count: 3 }, { name: "Hobgoblin", count: 1, hp: 20 }, { name: "Mystery Beast", count: 1 }],
    addedAt: 2,
  },
  { id: "it:Orcs and Giant", name: "Orcs and Giant", from: "Initiative Tracker", creatures: [{ name: "Bugbear", count: 2 }], addedAt: 1 },
];
const encountersPayload = () => ({ encounters: [...staged].sort((a, b) => b.addedAt - a.addedAt), art: creatureArt });
const partiesPayload = () => ({
  art: tokenArt,
  parties: [{ name: "LiS", members: ["Berald", "Dogg"], source: "bridge" }, ...ownParties.map((p) => ({ ...p, source: "bridge" }))],
  pcs: ["Berald", "Dogg", "Malakyr", ...ownParties.flatMap((p) => p.members)],
});

let failSaveParty = false;
let failHellos = 0;
let hellos = 0;
const server = H.startBridgeServer({
  port: H.DEFAULT_PORT,
  allowedOrigins: H.EXTENSION_ORIGINS,
  version: "test",
  onLog: () => undefined,
  onMessage: async (msg, reply) => {
    const ok = (result) => reply({ id: msg.id, ok: true, result });
    if (msg.kind === "hello") {
      hellos++;
      if (failHellos > 0) {
        failHellos--;
        reply({ id: msg.id, ok: false, error: "busy" });
        return;
      }
      ok({ protocol: H.PROTOCOL_VERSION, vault: "TestVault", bestiaryVersion: version, creatureCount: entries.length, statblocksPlugin: true });
    } else if (msg.kind === "getBestiary") ok({ version, vault: "TestVault", creatures: entries });
    else if (msg.kind === "showCreature") {
      const exact = byKey().get(H.matchKey(msg.name)) ?? null;
      if (exact) shown.push(exact);
      ok({ shown: exact });
    } else if (msg.kind === "getParties") ok(partiesPayload());
    else if (msg.kind === "saveParty") {
      if (failSaveParty) {
        reply({ id: msg.id, ok: false, error: "disk full" });
        return;
      }
      ownParties = [...ownParties.filter((p) => p.name !== msg.name), { name: msg.name, members: msg.members }];
      ok(partiesPayload());
    } else if (msg.kind === "saveTokenArt") {
      for (const [name, art] of Object.entries(msg.art)) {
        if (art) tokenArt[name] = art;
        else delete tokenArt[name];
      }
      ok(partiesPayload());
    } else if (msg.kind === "getEncounters") ok(encountersPayload());
    else if (msg.kind === "removeEncounter") {
      staged = staged.filter((e) => e.id !== msg.encounterId);
      ok(encountersPayload());
    } else if (msg.kind === "saveCreatureArt") {
      for (const [name, art] of Object.entries(msg.art)) {
        if (art) creatureArt[name] = art;
        else delete creatureArt[name];
      }
      ok(encountersPayload());
    } else if (msg.kind === "deleteParty") {
      ownParties = ownParties.filter((p) => p.name !== msg.name);
      ok(partiesPayload());
    } else reply({ id: msg.id, ok: false, error: "unknown" });
  },
});
await server.listening;

// ------------------------------------------------------------ browser + fake Owlbear
const EXT = "https://gizmo73.github.io/owlbear-obsidian-bestiary/";
const types = { ".js": "text/javascript", ".html": "text/html", ".svg": "image/svg+xml", ".json": "application/json", ".css": "text/css" };
// Obsidian 1.13.7 (Chromium 150) allowed this; newer stock Chromium blocks public -> loopback, so relax it here.
const browser = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console error:", m.text()));
await page.route("https://www.owlbear.rodeo/**", async (route) =>
  route.fulfill({ contentType: "text/html", body: await readFile(join(root, "test", "fake-owlbear.html")) }),
);
// Stand-in pictures from the GM's Owlbear library: a colour per file name.
await page.route("https://assets.example/**", (route) => {
  const hue = [...route.request().url()].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 7);
  return route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="hsl(${hue} 60% 55%)"/></svg>` });
});
await page.route(`${EXT}**`, async (route) => {
  const name = new URL(route.request().url()).pathname.replace("/owlbear-obsidian-bestiary/", "") || "index.html";
  const ext = name.slice(name.lastIndexOf("."));
  try {
    route.fulfill({ contentType: types[ext] ?? "text/plain", body: await readFile(join(root, "docs", name)) });
  } catch {
    route.fulfill({ status: 404, body: "not found" });
  }
});

await page.goto(`https://www.owlbear.rodeo/room/test?ext=${encodeURIComponent(EXT)}`);
await page.evaluate(() => {
  host.addToken("kuo", "Kuo Toa B", 300, 300);
  host.addToken("g1", "Goblin 2", 600, 300);
  host.addToken("g2", "Goblin 3", 750, 300);
  host.addToken("map", "Goblin Camp", 0, 0);
  host.state.items.find((i) => i.id === "map").layer = "MAP";
});
await page.evaluate(() => host.open("background", "background.html", 0, 0));
await page.evaluate(() => host.open("popover", "popover.html", 360, 560));
const frame = (name) => page.frame({ name });
const connText = () => frame("popover").locator(".conn-status").first().textContent();

// 1. connection + bestiary sync
await frame("popover").waitForSelector(".conn.ok", { timeout: 15000 }).catch(() => undefined);
const statusText = (await connText()) ?? "";
check("panel shows connected + creature count", /Connected to “TestVault”/.test(statusText) && /6 creatures/.test(statusText), statusText.replace(/\s+/g, " "));

// the setup sections start collapsed (the list is what matters); open them for the rest of the run
check("setup sections start collapsed", (await frame("popover").locator("details.sec[open]").count()) === 0 && (await frame("popover").locator("details.sec").count()) === 4, String(await frame("popover").locator("details.sec").count()));
check("map tab is on by default", (await frame("popover").locator("#tab-map.on").count()) === 1 && (await frame("popover").locator("#tab-theatre.on").count()) === 0);
for (const name of ["party", "add", "encounters", "options"]) await frame("popover").locator(`details.sec[data-sec='${name}'] > summary`).click();
await page.waitForTimeout(300);
check("opened sections stay open after a redraw", (await frame("popover").locator("details.sec[open]").count()) === 4);

// 2. context menu registered with absolute URLs
const menu = await page.evaluate(() => Object.values(host.state.menus)[0]);
check("context menu registered for GM characters", menu?.icons?.[0]?.filter?.roles?.[0] === "GM" && menu.icons[0].filter.every[0].value === "CHARACTER");
check("menu embed + icon use absolute Pages URLs", menu?.embed?.url === `${EXT}menu.html` && menu.icons[0].icon === `${EXT}icon.svg`, menu?.embed?.url);

// 3. selecting an unlinked token whose name matches opens it in the Creature pane
await page.evaluate(() => host.select(["kuo"]));
await page.waitForTimeout(500);
check('select "Kuo Toa B" -> Creature pane shows Kuo-Toa', shown.at(-1) === "Kuo-Toa", shown.join(","));
await page.evaluate(() => host.select(["map"]));
await page.waitForTimeout(300);
check("selecting a map item does nothing", shown.length === 1);

// 4. assign both goblins from the right-click menu
await page.evaluate(() => host.select(["g1", "g2"]));
await page.evaluate(() => host.open("menu", "menu.html", 240, 230));
const m = () => frame("menu");
await m().waitForSelector("#q");
check("search prefilled from token name", (await m().locator("#q").inputValue()) === "Goblin");
const first = await m().locator("#results li").first().innerText();
check("best match listed first", first.startsWith("Goblin") && /HP 7/.test(first), first.replace(/\s+/g, " "));
await m().locator("#results").screenshot({ path: join(tmp, "menu-assign.png") });
await m().locator("#q").press("Enter");
await m().waitForSelector("#hp");
const meta = await page.evaluate(() => host.state.items.filter((i) => i.id.startsWith("g")).map((i) => i.metadata["com.gizmo73.obsidian-bestiary/creature"]));
check("both goblins linked with their own HP, numbered 1 and 2", meta.length === 2 && meta.every((c) => c?.name === "Goblin" && c.hp === 7 && c.maxHp === 7 && c.ac === 15 && c.init === 2) && meta.map((c) => c.n).join() === "1,2", JSON.stringify(meta[0]));
check("assigning opens the creature in Obsidian", shown.at(-1) === "Goblin");
const plate = (id) => page.evaluate((i) => host.state.items.find((x) => x.id === i)?.text?.plainText, id);
await page.waitForTimeout(300);
check("players' name plates get just the number (no bestiary name): #1, #2", (await plate("g1")) === "#1" && (await plate("g2")) === "#2", `${await plate("g1")} / ${await plate("g2")}`);

// 5. HP maths from the menu, applied to the whole selection
const hpOf = () => page.evaluate(() => host.state.items.filter((i) => i.id.startsWith("g")).map((i) => i.metadata["com.gizmo73.obsidian-bestiary/creature"]?.hp));
const type = async (text) => {
  await m().locator("#hp").fill(text);
  await m().locator("#hp").press("Enter");
  await page.waitForTimeout(250);
};
await type("5");
check("'5' deals 5 damage to both", JSON.stringify(await hpOf()) === "[2,2]");
await type("+10");
check("'+10' heals but stops at max", JSON.stringify(await hpOf()) === "[7,7]");
await type("-9");
check("'-9' can take HP below 0", JSON.stringify(await hpOf()) === "[-2,-2]");
await page.waitForTimeout(300);
const labels = await page.evaluate(() => host.state.local.map((l) => ({ for: l.attachedTo, type: l.type, text: l.text.plainText, fill: l.text.style.fillColor, size: l.text.style.fontSize, top: l.position.y, bottom: l.position.y + l.text.height, noScale: (l.disableAttachmentBehavior ?? []).includes("SCALE") })));
// Tokens are 150 wide at y=300, so their top edge is y=225.
check("GM-only HP text above each goblin, 24pt map text", labels.length === 2 && labels.every((l) => l.type === "TEXT" && /^#[12] -2\/7$/.test(l.text) && l.fill === "#ff6b6b" && l.size === 24 && l.bottom === 225 && l.noScale), JSON.stringify(labels[0]));
await page.evaluate(() => {
  host.state.items.find((i) => i.id === "g1").scale = { x: 2, y: 2 };
  host.select(["g1", "g2"]);
});
// "0" damage rewrites the link, which fires the change event that re-checks labels.
await m().locator("#hp").fill("0");
await m().locator("#hp").press("Enter");
await page.waitForTimeout(400);
const resized = await page.evaluate(() => host.state.local.filter((l) => l.attachedTo === "g1").map((l) => l.metadata["com.gizmo73.obsidian-bestiary/hp-label"].fit));
check("resized token gets its HP text re-placed", resized.length === 1 && resized[0].startsWith("2,2,"), JSON.stringify(resized));
await m().locator("body").screenshot({ path: join(tmp, "menu-hp.png") });
await type("+3");
check("healing from below 0 starts at 0", JSON.stringify(await hpOf()) === "[3,3]");
await type("max 10");
check("'max 10' raises max, keeps damage taken", JSON.stringify(await page.evaluate(() => host.state.items.filter((i) => i.id.startsWith("g")).map((i) => { const c = i.metadata["com.gizmo73.obsidian-bestiary/creature"]; return `${c.hp}/${c.maxHp}`; }))) === '["6/10","6/10"]');
await type("lots");
check("bad input explains the syntax", /Try 7, \+5, =20/.test(await m().locator("#msg").innerText()));

// 6. change statblock, then unlink
await m().locator("#change").click();
await m().locator("#q").fill("hob");
await m().locator("#q").press("Enter");
await m().waitForSelector("#hp");
check("change statblock resets HP to the new creature", JSON.stringify(await hpOf()) === "[11,11]");
const reskinOf = () => page.evaluate(() => host.state.items.filter((i) => i.id.startsWith("g")).map((i) => i.metadata["com.gizmo73.obsidian-bestiary/creature"]?.reskin ?? false));
check("Change is permanent: the token isn't marked as a stand-in", JSON.stringify(await reskinOf()) === "[false,false]");
await m().locator("#change-temp").click();
check("Temporary opens the search with its box ticked", await m().locator("#temp").isChecked());
await m().locator("#q").fill("goblin boss");
await m().locator("#q").press("Enter");
await m().waitForSelector("#hp");
check("a temporary assignment marks the tokens as stand-ins", JSON.stringify(await reskinOf()) === "[true,true]");
await page.waitForTimeout(500);
{
  await page.evaluate(() => host.editItems((items) => { for (const i of items.filter((x) => x.id.startsWith("g"))) i.text.plainText = "Guard"; })); // the GM names the generic tokens
  await page.waitForTimeout(700);
  const plates = await page.evaluate(() => host.state.items.filter((i) => i.id.startsWith("g")).map((i) => i.text?.plainText ?? ""));
  const names = await frame("popover").locator("ol.order li.monster .name").allInnerTexts();
  check("a stand-in token is listed by its name plate, not the statblock's name", plates.length === 2 && plates.every((t) => t && names.includes(t)) && !names.some((n) => /Goblin Boss/.test(n)), `${plates} / ${names}`);
  await page.evaluate(() => host.editItems((items) => { for (const i of items.filter((x) => x.id.startsWith("g"))) i.text.plainText = ""; })); // back to unlabelled for the checks below
  await page.waitForTimeout(700);
}
await m().locator("#change").click();
check("Change starts unticked again", !(await m().locator("#temp").isChecked()));
await m().locator("#q").fill("hob");
await m().locator("#q").press("Enter");
await m().waitForSelector("#hp");
check("a permanent assignment clears the mark", JSON.stringify(await reskinOf()) === "[false,false]");
{
  // Default is the statblock; a renamed plate (not the creature's own name, not "#N") wins, on any token.
  const setPlates = (a, b) => page.evaluate(([a, b]) => host.editItems((items) => { const g = items.filter((x) => x.id.startsWith("g")); g[0].text.plainText = a; g[1].text.plainText = b; }), [a, b]);
  const listed = () => frame("popover").locator("ol.order li.monster .name").allInnerTexts();
  await page.waitForTimeout(5000); // the extension rewrites a token's plate at most 3 times in 5 s (makeWriteGuard)
  await setPlates("Mira", "Hobgoblin 2");
  await page.waitForTimeout(700);
  const names = await listed();
  check("a renamed token is listed by its plate (numbered, as there are two), a token named for its statblock by the statblock", names.includes("Mira 1") && names.some((n) => /^Hobgoblin \d$/.test(n)), `${names}`);
  await setPlates("", "");
  await page.waitForTimeout(700);
}
await m().locator("#unlink").click();
await page.waitForTimeout(400);
check("unlink removes link and labels", JSON.stringify(await hpOf()) === "[null,null]" && (await page.evaluate(() => host.state.local.length)) === 0);
check("unlinking gives the tokens their own (empty) labels back", (await plate("g1")) === "" && (await plate("g2")) === "", `${await plate("g1")} / ${await plate("g2")}`);

// 7. bestiary edits in Obsidian reach Owlbear
entries = [
  ...entries,
  H.toEntry({ name: "Bugbear", hp: 27, ac: 16, stats: [15, 14, 13, 8, 11, 9], cr: 1 }),
  // a creature note that shares a PC's name (like "Selestia" in the vault)
  H.toEntry({ name: "Malakyr", hp: 4, ac: 10, stats: [10, 10, 10, 10, 10, 10], cr: 0 }),
];
version = H.indexVersion(entries);
server.broadcast({ push: "bestiaryChanged", version, creatureCount: entries.length });
await page.waitForTimeout(800);
check("pushed bestiary change refetched", /8 creatures/.test((await connText()) ?? ""));
await page.evaluate(() => host.addToken("pc2", "Malakyr", 600, 600));
const shownBefore = shown.length;
await page.evaluate(() => host.select(["pc2"]));
await page.waitForTimeout(400);
check("a token named after a PC never opens the Creature pane", shown.length === shownBefore, shown.slice(shownBefore).join(","));

// ------------------------------------------------------------ 8. turn order
const P = () => frame("popover");
const sceneMeta = (key) => page.evaluate((k) => host.state.sceneMeta[`com.gizmo73.obsidian-bestiary/${k}`], key);
const rows = () => P().locator("ol.order li").evaluateAll((lis) => lis.map((li) => ({ id: li.dataset.id, cls: li.className, name: li.querySelector(".name").textContent, init: li.querySelector("input.init").value })));
const ringsOn = () => page.evaluate(() => host.state.local.filter((l) => l.metadata["com.gizmo73.obsidian-bestiary/turn-ring"]).map((l) => l.attachedTo).sort());

// link goblins and the Kuo-Toa again, and a PC token through the same menu
const link = async (tokenIds, query) => {
  await page.evaluate((ids) => host.select(ids), tokenIds);
  await page.evaluate(() => host.open("menu", "menu.html", 240, 230));
  await m().waitForSelector("#q, #change");
  if (await m().locator("#change").count()) await m().locator("#change").click(); // already linked: pick another
  await m().waitForSelector("#q");
  await m().locator("#q").fill(query);
  await m().locator("#q").press("Enter");
  await m().waitForSelector(".hp");
  page.evaluate(() => host.close("menu"));
};
const pcOf = (id) => page.evaluate((i) => host.state.items.find((x) => x.id === i)?.metadata["com.gizmo73.obsidian-bestiary/pc"]?.name ?? null, id);
await page.evaluate(() => host.addToken("pc1", "Berald token", 450, 600));
await link(["g1", "g2"], "goblin");
await link(["kuo"], "kuo toa");
await page.evaluate(() => host.addToken("pc3", "Dogg token", 550, 600));
await link(["pc3"], "Dogg");
await link(["pc1"], "Ber");
check("PC token linked through the menu search", (await page.evaluate(() => host.state.items.find((i) => i.id === "pc1").metadata["com.gizmo73.obsidian-bestiary/pc"]?.name)) === "Berald");

// A numbered creature token switched to a PC gets its own label back.
await page.evaluate(() => {
  host.addToken("sw1", "Wolf A", 100, 900, "Rex");
  host.addToken("sw2", "Wolf B", 250, 900, "Rex");
});
await link(["sw1", "sw2"], "hobgoblin");
await page.waitForTimeout(400);
check("two labelled tokens of one creature are numbered: Rex 1, Rex 2", (await plate("sw1")) === "Rex 1" && (await plate("sw2")) === "Rex 2", `${await plate("sw1")} / ${await plate("sw2")}`);
await link(["sw1"], "Dogg");
await page.waitForTimeout(400);
check("switching one to a PC restores its own label; the other, now alone, loses its number", (await plate("sw1")) === "Rex" && (await plate("sw2")) === "Rex" && (await pcOf("sw1")) === "Dogg", `${await plate("sw1")} / ${await plate("sw2")}`);
await page.evaluate(() => host.editItems((items) => items.splice(0, items.length, ...items.filter((i) => !i.id.startsWith("sw")))));
await page.waitForTimeout(300);

await P().waitForSelector("#party option[value='LiS']", { state: "attached" });
await P().locator("#party").selectOption("LiS");
await page.waitForTimeout(300);
check("choosing a party selects its members", JSON.stringify((await sceneMeta("combat")).members) === '["Berald","Dogg"]');
check("each member gets a ticked checkbox", (await P().locator(".pick-member:checked").count()) === 2);
let r = await rows();
check("order lists each token and the PCs", JSON.stringify(r.map((x) => x.name).sort()) === JSON.stringify(["Berald", "Dogg", "Goblin 1", "Goblin 2", "Kuo-Toa"]), r.map((x) => x.name).join(", "));

await P().evaluate(() => { Math.random = () => 0.5; }); // d20 -> 11
await P().locator("#roll").click();
await page.waitForTimeout(300);
let init = (await sceneMeta("combat")).init;
check("Roll: goblins share one roll (d20 + Dex), Kuo-Toa its own", init["t:g1"] === 13 && init["t:g2"] === 13 && init["t:kuo"] === 11 && init["p:berald"] === undefined, JSON.stringify(init));
// Reroll: every monster gets a fresh roll (still shared per creature); put it back afterwards.
await P().evaluate(() => { Math.random = () => 0.95; }); // d20 -> 20
await P().locator("#reroll-all").click();
await page.waitForTimeout(300);
init = (await sceneMeta("combat")).init;
check("Reroll: monsters roll again, goblins still share one roll", init["t:g1"] === 22 && init["t:g2"] === 22 && init["t:kuo"] === 20, JSON.stringify(init));
await P().evaluate(() => { Math.random = () => 0.5; });
await P().locator("#reroll-all").click();
await page.waitForTimeout(300);
init = (await sceneMeta("combat")).init;
check("...and again, back to the earlier numbers", init["t:g1"] === 13 && init["t:kuo"] === 11, JSON.stringify(init));
const setInit = async (id, value) => {
  const input = P().locator(`li[data-id='${id}'] input.init`);
  await input.fill(String(value));
  await input.press("Enter");
  await page.waitForTimeout(200);
};
await setInit("p:berald", 20);
await setInit("p:dogg", 13);
r = await rows();
check("sorted high to low, ties go to monsters", JSON.stringify(r.map((x) => x.id)) === '["p:berald","t:g1","t:g2","p:dogg","t:kuo"]', r.map((x) => x.id).join(","));
const arrows = async (id) => ({ up: await P().locator(`li[data-id='${id}'] .move-up`).count(), down: await P().locator(`li[data-id='${id}'] .move-down`).count() });
check("up/down arrows only on rows tied with a neighbour", JSON.stringify([await arrows("p:berald"), await arrows("t:g1"), await arrows("p:dogg"), await arrows("t:kuo")]) === JSON.stringify([{ up: 0, down: 0 }, { up: 0, down: 1 }, { up: 1, down: 0 }, { up: 0, down: 0 }]));
await P().locator("li[data-id='p:dogg'] .move-up").click();
await page.waitForTimeout(250);
await P().locator("li[data-id='p:dogg'] .move-up").click();
await page.waitForTimeout(300);
r = await rows();
check("Dogg moved up past both goblins on 13", JSON.stringify(r.map((x) => x.id)) === '["p:berald","p:dogg","t:g1","t:g2","t:kuo"]', r.map((x) => x.id).join(","));
check("players' list follows the hand-made order", JSON.stringify((await sceneMeta("order")).entries.map((e) => e.name)) === '["Berald","Dogg","#1","#2","Creature"]', JSON.stringify((await sceneMeta("order")).entries.map((e) => e.name)));
await P().locator("li[data-id='p:dogg'] .move-down").click();
await page.waitForTimeout(250);
await P().locator("li[data-id='p:dogg'] .move-down").click();
await page.waitForTimeout(300);
r = await rows();
check("...and back down again", JSON.stringify(r.map((x) => x.id)) === '["p:berald","t:g1","t:g2","p:dogg","t:kuo"]', r.map((x) => x.id).join(","));

await P().locator("li[data-id='t:kuo'] .hold").click();
await page.waitForTimeout(200);
const kuoVisible = () => page.evaluate(() => host.state.items.find((i) => i.id === "kuo").visible);
check("panel eye holds Kuo-Toa back without touching its token", (await kuoVisible()) === true && (await sceneMeta("combat")).held.includes("t:kuo") && (await rows()).find((x) => x.id === "t:kuo").cls.includes("held"));

await P().locator("#next").click(); // Start
await page.waitForTimeout(500);
let c = await sceneMeta("combat");
check("Start: round 1, Berald first, his token selected + ringed", c.round === 1 && c.turn === "p:berald" && JSON.stringify(await page.evaluate(() => host.state.selection)) === '["pc1"]' && JSON.stringify(await ringsOn()) === '["pc1"]');
await P().locator("body").screenshot({ path: join(tmp, "panel-gm.png") });

await P().locator("#next").click();
await page.waitForTimeout(500);
c = await sceneMeta("combat");
check("Next: Goblin 1 alone, selected + ringed, statblock opened", c.turn === "t:g1" && JSON.stringify(await page.evaluate(() => host.state.selection)) === '["g1"]' && JSON.stringify(await ringsOn()) === '["g1"]' && shown.at(-1) === "Goblin");
await P().locator("#next").click();
await page.waitForTimeout(400);
c = await sceneMeta("combat");
check("Next: then Goblin 2", c.turn === "t:g2" && JSON.stringify(await page.evaluate(() => host.state.selection)) === '["g2"]' && JSON.stringify(await ringsOn()) === '["g2"]');

await P().locator("#next").click();
await page.waitForTimeout(300);
c = await sceneMeta("combat");
check("Next: Dogg (held Kuo-Toa will be skipped after him)", c.turn === "p:dogg" && JSON.stringify(await ringsOn()) === '["pc3"]', JSON.stringify(await ringsOn()));
await P().locator("#next").click();
await page.waitForTimeout(300);
c = await sceneMeta("combat");
check("Next skips held Kuo-Toa and wraps to round 2", c.turn === "p:berald" && c.round === 2);
await P().locator("#prev").click();
await page.waitForTimeout(300);
c = await sceneMeta("combat");
check("Previous goes back a round", c.turn === "p:dogg" && c.round === 1);

await P().locator("li[data-id='t:g2'] .name").click();
await page.waitForTimeout(300);
check("clicking a row selects its token (and opens the statblock)", JSON.stringify(await page.evaluate(() => host.state.selection)) === '["g2"]' && shown.at(-1) === "Goblin");

// damage and healing from the panel
const tokenHp = (id) => page.evaluate((i) => host.state.items.find((x) => x.id === i).metadata["com.gizmo73.obsidian-bestiary/creature"].hp, id);
const panelHp = async (id, text) => {
  await P().locator(`li[data-id='${id}'] .chip`).click();
  await P().locator(`li[data-id='${id}'] .hp-input`).fill(text);
  await P().locator(`li[data-id='${id}'] .hp-input`).press("Enter");
  await page.waitForTimeout(300);
};
await page.waitForTimeout(1100); // the background page ignores repeat opens of one creature within a second
const shownBeforeChip = shown.length;
await P().locator("li[data-id='t:g1'] .chip").click();
await page.waitForTimeout(300);
check("clicking a monster's HP opens its statblock", shown.length === shownBeforeChip + 1 && shown.at(-1) === "Goblin", shown.slice(shownBeforeChip).join(","));
await P().locator("li[data-id='t:g1'] .hp-input").press("Escape");
await panelHp("t:g1", "4");
check("panel: '4' damages just Goblin 1", (await tokenHp("g1")) === 3 && (await tokenHp("g2")) === 7);
await panelHp("t:g1", "+2");
check("panel: '+2' heals", (await tokenHp("g1")) === 5 && (await P().locator("li[data-id='t:g1'] .chip").textContent()) === "5/7");
await P().locator("li[data-id='t:g1'] .chip").click();
await P().locator("li[data-id='t:g1'] .hp-input").fill("lots");
await P().locator("li[data-id='t:g1'] .hp-input").press("Enter");
await page.waitForTimeout(200);
check("panel: bad input explains the syntax", /Try 7, \+5, =20/.test(await P().locator(".error").first().innerText()));
await P().locator("li[data-id='t:g1'] .hp-input").press("Escape");
await panelHp("t:g1", "=0");
await panelHp("t:g2", "9");
check("0 HP alone doesn't grey a goblin out", (await rows()).filter((x) => x.id.startsWith("t:g")).every((x) => !x.cls.includes("held")));
await P().locator("li[data-id='t:g1'] .skull").click(); // only the skull takes a goblin out
await page.waitForTimeout(300);
await P().locator("li[data-id='t:g2'] .skull").click();
await page.waitForTimeout(300);
check("skulled goblins greyed in the GM list", (await rows()).filter((x) => x.id.startsWith("t:g")).every((x) => x.cls.includes("held")));
await P().locator("body").screenshot({ path: join(tmp, "panel-gm-hp.png") });
await P().locator("#next").click(); // Dogg -> wraps to Berald (round 2)
await page.waitForTimeout(300);
await P().locator("#next").click(); // Berald -> skips goblins -> Dogg
await page.waitForTimeout(300);
c = await sceneMeta("combat");
check("Next skips skulled monsters", c.turn === "p:dogg" && c.round === 2, JSON.stringify({ turn: c.turn, round: c.round }));

// what players get
let order = await sceneMeta("order");
check("player order: names only, no held/downed, active marked", JSON.stringify(order) === JSON.stringify({ round: 2, entries: [{ name: "Berald", active: false }, { name: "Dogg", active: true }] }), JSON.stringify(order));
await P().locator("li[data-id='t:kuo'] .hold").click(); // Kuo-Toa joins the fight
await page.waitForTimeout(400);
order = await sceneMeta("order");
check("panel eye again brings it into the turn order and the players' list", (await kuoVisible()) === true && order.entries.some((e) => e.name === "Creature") && !(await rows()).find((x) => x.id === "t:kuo").cls.includes("held"));
await page.evaluate(() => host.editItems((items) => { items.find((i) => i.id === "kuo").visible = false; })); // hidden with Owlbear's own hide
await page.waitForTimeout(400);
order = await sceneMeta("order");
check("hiding the token on the map only drops it from the players' list", !order.entries.some((e) => /Kuo/.test(e.name)) && !(await rows()).find((x) => x.id === "t:kuo").cls.includes("held"));
await P().locator("#next").click(); // Dogg -> Kuo-Toa (goblins are down)
await page.waitForTimeout(300);
check("...and it still takes its turn", (await sceneMeta("combat")).turn === "t:kuo", (await sceneMeta("combat")).turn);
await page.evaluate(() => host.editItems((items) => { items.find((i) => i.id === "kuo").visible = true; }));
await page.waitForTimeout(400);
order = await sceneMeta("order");
check("unhiding on the map shows it to players again", order.entries.some((e) => e.name === "Creature"));

// a copy-pasted goblin carries Goblin 1's number; it gets the next free one
await page.evaluate(() => host.editItems((items) => {
  const g1 = items.find((i) => i.id === "g1");
  items.push({ ...JSON.parse(JSON.stringify(g1)), id: "g3", zIndex: 5, position: { x: 900, y: 300 } });
}));
await page.waitForTimeout(500);
check("copy-pasted token renumbered as Goblin 3", (await page.evaluate(() => host.state.items.find((i) => i.id === "g3").metadata["com.gizmo73.obsidian-bestiary/creature"].n)) === 3 && (await rows()).some((x) => x.name === "Goblin 3"));
check("...and its name plate says #3", (await plate("g3")) === "#3" && (await plate("g1")) === "#1", await plate("g3"));
check("a lone creature keeps its plain label", (await plate("kuo")) === "");
await page.evaluate(() => host.editItems((items) => { items.find((i) => i.id === "g2").text.plainText = "Boss"; }));
await page.waitForTimeout(400);
check("renaming a numbered token keeps the number on the new name", (await plate("g2")) === "Boss 2", await plate("g2"));

// make a party in Owlbear (saved by the plugin)
await P().locator("#new-party").click();
await P().locator("#party-name").fill("Skirmish");
await P().locator("#party-form .member input[value='Malakyr']").check();
await P().locator("#party-extra").fill("Zed");
await P().locator("#party-form button[type=submit]").click();
await page.waitForTimeout(500);
check("new party saved through the plugin and applied", JSON.stringify(ownParties) === '[{"name":"Skirmish","members":["Malakyr","Zed"]}]' && (await sceneMeta("combat")).party === "Skirmish", JSON.stringify([ownParties, (await sceneMeta("combat")).party]));
check("panel lists it with the other parties, with Edit", (await P().locator("#party option").allTextContents()).includes("Skirmish") && (await P().locator("#edit-party").count()) === 1);

// an update from Obsidian must not wipe a half-typed party form
await P().locator("#new-party").click();
await P().locator("#party-name").fill("Half typed");
server.broadcast({ push: "partiesChanged" });
await page.waitForTimeout(500);
await P().locator("#party-name").blur();
await page.waitForTimeout(200);
check("a partiesChanged push leaves an open party form alone", (await P().locator("#party-form").count()) === 1 && (await P().locator("#party-name").inputValue()) === "Half typed", `${await P().locator("#party-form").count()}`);
// a failed save keeps the form open and doesn't touch the scene's party
failSaveParty = true;
await P().locator("#party-form button[type=submit]").click();
await page.waitForTimeout(500);
check("a failed party save shows the error, keeps the form, and leaves the scene's party alone", (await P().locator("#party-form .error").innerText()) === "disk full" && (await sceneMeta("combat")).party === "Skirmish", `${await P().locator("#party-form").count()} ${await P().locator("body").innerText().then((t) => t.slice(0, 200).replace(/\s+/g, " "))}`);
failSaveParty = false;
await P().locator("#party-cancel").click();
await page.waitForTimeout(200);

// insert the party: Malakyr's token is already on the map (named, unlinked); Zed's image is picked
const asset = (name) => ({
  name,
  image: { url: `https://assets.example/${name}.png`, mime: "image/png", width: 300, height: 300 },
  grid: { dpi: 300, offset: { x: 150, y: 150 } },
  scale: { x: 1, y: 1 },
  rotation: 0,
  text: { type: "PLAIN", plainText: "", richText: [{ type: "paragraph", children: [{ text: "" }] }], style: {}, width: "AUTO", height: "AUTO" },
  textItemType: "LABEL",
  visible: true,
  locked: false,
  type: "CHARACTER",
});
const PLAIN = "placeholder-token";
const pickerCount = () => page.evaluate(() => host.state.pickerCalls.length);
/** A row in one of the panel's token lists. */
const tok = (sec, name) => P().locator(`details.sec[data-sec='${sec}'] .tok[data-name='${name}']`);
const nextPicks = (...sets) => page.evaluate((q) => { host.state.pickQueue = q; }, sets);
const byImage = (name) => page.evaluate((n) => host.state.items.filter((i) => i.image?.url?.endsWith(`/${n}.png`)), name);
// untick Zed: Insert party leaves him out (and doesn't open the picker for him)
const callsBeforeTick = (await page.evaluate(() => host.state.pickerCalls)).length;
await P().locator(".pick-member[value='Zed']").uncheck();
await P().locator("#insert-party").click();
await page.waitForTimeout(700);
check("an unticked character isn't inserted and no picker opens for them", (await byImage("Zed")).length === 0 && (await page.evaluate(() => host.state.pickerCalls)).length === callsBeforeTick && (await pcOf("pc2")) === "Malakyr");
check("...and the tick is remembered", (await P().locator(".pick-member[value='Zed']:checked").count()) === 0 && (await P().locator(".pick-member:checked").count()) === 1);
await P().locator(".pick-member[value='Zed']").check();
check("a character without an image shows a ? in the panel", (await tok("party", "Zed").locator(".thumb").innerText()) === "?" && /Choose/.test(await tok("party", "Zed").innerText()));
await P().locator("#insert-party").click();
await page.waitForTimeout(700);
let zed = await byImage(PLAIN);
check("Insert party asks for nothing: a character without an image gets a plain token, linked and named", (await pickerCount()) === 0 && zed.length === 1 && zed[0].layer === "CHARACTER" && zed[0].metadata["com.gizmo73.obsidian-bestiary/pc"]?.name === "Zed" && zed[0].text.plainText === "Zed", JSON.stringify(zed));
check("a token already named after a PC gets linked, not duplicated", (await pcOf("pc2")) === "Malakyr" && (await page.evaluate(() => host.state.items.filter((i) => i.name === "Malakyr").length)) === 1);
check("placed at the view centre, snapped to the grid", zed[0].position.y === 375 && zed[0].position.x % 150 === 75, JSON.stringify(zed[0].position));
check("the panel lists who has a plain token", (await P().locator("details.sec[data-sec='plain-tokens'] .tok").count()) === 1 && (await tok("plain-tokens", "Zed").count()) === 1);
await P().locator("#insert-party").click();
await page.waitForTimeout(500);
check("a plain token counts as being on the map, and is never remembered as the character's image", (await byImage(PLAIN)).length === 1 && !tokenArt.Zed);

// dismissing the picker changes nothing; choosing swaps the image into the plain token
await tok("party", "Zed").locator("button.tok-pick").last().click();
await page.waitForTimeout(400);
let pickerCalls = await page.evaluate(() => host.state.pickerCalls);
check("Choose opens the picker for that character alone, searched by name", pickerCalls.length === 1 && pickerCalls[0].defaultSearch === "Zed" && pickerCalls[0].multiple === false, JSON.stringify(pickerCalls));
check("dismissing it changes nothing", (await byImage(PLAIN)).length === 1 && !tokenArt.Zed && (await tok("party", "Zed").locator(".thumb").innerText()) === "?");
await nextPicks([asset("elf-ranger-03")]);
await tok("party", "Zed").locator(".thumb").click();
await page.waitForTimeout(600);
const dressed = await byImage("elf-ranger-03");
check("a chosen image is that character's whatever its file is called, and swaps into the same token", dressed.length === 1 && dressed[0].id === zed[0].id && dressed[0].metadata["com.gizmo73.obsidian-bestiary/pc"]?.name === "Zed" && (await byImage(PLAIN)).length === 0);
check("...it's saved in the vault, shown in the panel, and off the plain list", tokenArt.Zed?.image.url.endsWith("/elf-ranger-03.png") && (await tok("party", "Zed").locator(".thumb img").getAttribute("src"))?.endsWith("/elf-ranger-03.png") && (await P().locator("details.sec[data-sec='plain-tokens']").count()) === 0);

// several at once: by file name, the rest handed out by hand
await nextPicks([asset("Zed"), asset("Owl Familiar"), asset("IMG_0042")]);
await P().locator("#insert-party + .tok-several").click();
await page.waitForTimeout(600);
pickerCalls = await page.evaluate(() => host.state.pickerCalls);
check("Pick several opens one picker for everyone", pickerCalls.length === 3 && !pickerCalls[2].defaultSearch && pickerCalls[2].multiple === true);
check("...a file named after someone is theirs; the others wait, and nothing lands on the map", tokenArt.Zed.image.url.endsWith("/Zed.png") && (await P().locator(".tok.spare").count()) === 2 && (await byImage("Owl Familiar")).length === 0 && (await byImage("IMG_0042")).length === 0);
await P().locator("body").screenshot({ path: join(tmp, "panel-pick-several.png") });
await P().locator(".tok.spare", { hasText: "IMG_0042" }).locator("select").selectOption({ label: "Malakyr (no image)" });
await page.waitForTimeout(400);
check("...a waiting image is given to whoever it's for", tokenArt.Malakyr?.image.url.endsWith("/IMG_0042.png") && (await P().locator(".tok.spare").count()) === 1);
await P().locator(".tok.spare .spare-drop").click();
await page.waitForTimeout(200);
check("...and one can be left out", (await P().locator(".tok.spare").count()) === 0);
await P().locator("body").screenshot({ path: join(tmp, "panel-insert.png") });

// next time: straight from the saved image; cleared, a plain token again
const dropZed = async () => {
  await page.evaluate((k) => host.editItems((items) => items.splice(0, items.length, ...items.filter((i) => i.metadata[k]?.name !== "Zed"))), "com.gizmo73.obsidian-bestiary/pc");
  await page.waitForTimeout(300);
};
await dropZed();
await P().locator("#insert-party").click();
await page.waitForTimeout(600);
check("Insert party uses the image chosen beforehand", (await byImage("Zed")).length === 1 && (await byImage("Zed"))[0].metadata["com.gizmo73.obsidian-bestiary/pc"]?.name === "Zed");
await P().locator("#insert-party").click();
await page.waitForTimeout(400);
check("nothing duplicated when everyone is already on the map", (await byImage("Zed")).length === 1 && (await P().locator(".notice").count()) === 0);
await tok("party", "Zed").locator(".tok-clear").click();
await page.waitForTimeout(400);
await P().locator("#insert-party").click();
await page.waitForTimeout(500);
check("a cleared image is forgotten, and not learned back from the token on the map", !tokenArt.Zed && (await tok("party", "Zed").locator(".thumb").innerText()) === "?" && (await byImage("Zed")).length === 1);
await dropZed();
await P().locator("#insert-party").click();
await page.waitForTimeout(500);
check("...so the next one is plain", (await byImage(PLAIN)).length === 1 && (await byImage("Zed")).length === 0);
await dropZed();

// when Owlbear refuses the picker: say why, and learn tokens from the map instead
await page.evaluate(() => host.editItems((items) => items.splice(0, items.length, ...items.filter((i) => i.id !== "pc3")))); // Dogg's token leaves the map
await P().locator("#party").selectOption("LiS"); // Berald (on the map) + Dogg (no token yet)
await page.waitForTimeout(300);
await page.evaluate(() => { host.state.pickerError = { code: "ASSETS_UNAVAILABLE" }; });
const beforeError = await pickerCount();
await tok("party", "Dogg").locator(".thumb").click();
await page.waitForTimeout(600);
let notice = await P().locator(".notice").innerText();
check("picker failure shows Owlbear's actual error, after plainer retries", /ASSETS_UNAVAILABLE/.test(notice) && !/undefined/.test(notice) && (await pickerCount()) === beforeError + 3, notice);
check("...and says how to get going without it", /Drag Dogg onto the map/.test(notice));
await page.evaluate((a) => {
  host.state.pickerError = null;
  host.addToken("dogg", "Dogg", 900, 600);
  Object.assign(host.state.items.find((i) => i.id === "dogg"), { image: a.image, grid: a.grid });
}, asset("Dogg"));
await P().locator("#insert-party").click();
await page.waitForTimeout(500);
check("dragged-in token gets linked and its image remembered in the vault", (await pcOf("dogg")) === "Dogg" && tokenArt.Dogg?.image?.url.endsWith("/Dogg.png"));
await page.evaluate(() => host.editItems((items) => items.splice(items.findIndex((i) => i.id === "dogg"), 1)));
await page.waitForTimeout(300);
await P().locator("#insert-party").click();
await page.waitForTimeout(500);
check("next Insert party recreates it from the remembered image", (await byImage("Dogg")).length === 1 && (await byImage("Dogg"))[0].metadata["com.gizmo73.obsidian-bestiary/pc"]?.name === "Dogg" && (await pickerCount()) === beforeError + 3);

await P().locator("#end").click();
await P().locator("#end").click();
await page.waitForTimeout(300);
c = await sceneMeta("combat");
check("End (twice to confirm) clears rolls and round", c.round === 0 && Object.keys(c.init).length === 0 && JSON.stringify(await ringsOn()) === "[]");
await P().locator("#party").selectOption("LiS");
await page.waitForTimeout(300);
await P().locator("#roll").click();
await setInit("p:berald", 20);
await P().locator("#next").click();
await page.waitForTimeout(400);

// ------------------------------------------------------------ 9. encounters
const goblinsOnMap = () => page.evaluate(() => host.state.items.filter((i) => i.metadata["com.gizmo73.obsidian-bestiary/creature"]?.name === "Goblin"));
const opts = await P().locator("#encounter option").allTextContents();
check("panel lists the encounters sent from Obsidian, newest first", JSON.stringify(opts) === '["Foyer Gargoyles","Orcs and Giant"]', JSON.stringify(opts));
const encTok = (name) => tok("encounters", name);
const inside = await P().locator("details.sec[data-sec='encounters'] .tok .tok-name").allTextContents();
check("shows what's in it, with a token for each creature, none chosen yet", JSON.stringify(inside) === '["Goblin ×3","Hobgoblin","Mystery Beast"]' && /Castle Never/.test(await P().locator(".enc-summary").innerText()) && (await P().locator("details.sec[data-sec='encounters'] .thumb.none").count()) === 3, JSON.stringify(inside));
const before = (await goblinsOnMap()).map((g) => g.metadata["com.gizmo73.obsidian-bestiary/creature"].n).sort((a, b) => a - b);
const callsBefore = await pickerCount();
await nextPicks([asset("Goblin Token")]);
await encTok("Goblin").locator(".thumb").click();
await page.waitForTimeout(500);
const promptLog = await page.evaluate(() => host.state.log.filter((l) => l === "PICKER" || l.startsWith("NOTE Choose")).slice(-2));
check("the picker is announced with the creature it's for", JSON.stringify(promptLog) === JSON.stringify(["NOTE Choose the token for Goblin", "PICKER"]), JSON.stringify(promptLog));
await P().locator("#insert-encounter").click();
await page.waitForTimeout(900);
check("Insert places everyone without asking", (await pickerCount()) === callsBefore + 1);
const newGoblins = (await goblinsOnMap()).filter((g) => g.image?.url?.endsWith("/Goblin Token.png"));
check("monsters arrive hidden, linked and numbered after those already there", newGoblins.length === 3 && newGoblins.every((g) => g.visible === false) && JSON.stringify(newGoblins.map((g) => g.metadata["com.gizmo73.obsidian-bestiary/creature"].n).sort((a, b) => a - b)) === JSON.stringify([1, 2, 3].map((k) => Math.max(...before) + k)), JSON.stringify({ before, now: newGoblins.map((g) => g.metadata["com.gizmo73.obsidian-bestiary/creature"].n) }));
const plain = await byImage(PLAIN);
const hob = plain.find((i) => i.name === "Hobgoblin");
check("block's HP override used", hob?.metadata["com.gizmo73.obsidian-bestiary/creature"]?.maxHp === 20 && hob.visible === false);
const beast = plain.find((i) => i.name === "Mystery Beast");
check("creature not in the bestiary placed hidden and unlinked", beast && !beast.metadata["com.gizmo73.obsidian-bestiary/creature"] && beast.visible === false);
const ys = [...new Set([...newGoblins, hob, beast].map((i) => i.position.y))];
const snaps = await page.evaluate(() => host.state.snapCalls ?? []);
check("a Large creature's token covers 2×2 squares, on grid corners; Medium ones sit in the middle of a square", hob.scale.x === 2 && hob.scale.y === 2 && hob.position.x % 150 === 0 && hob.position.y % 150 === 0 && newGoblins.every((g) => g.scale.x === 1 && g.position.x % 150 === 75 && g.position.y % 150 === 75), JSON.stringify({ scale: hob.scale, pos: hob.position, snaps: snaps.slice(0, 5) }));
check("one row per creature at the view centre", ys.length === 3 && new Set(newGoblins.map((g) => g.position.y)).size === 1, JSON.stringify(ys));
check("creatures without an image get a plain token with their name", plain.length === 2 && hob.text.plainText === "Hobgoblin" && beast.text.plainText === "Mystery Beast");
check("only the chosen image is saved to the vault", JSON.stringify(Object.keys(creatureArt)) === '["Goblin"]');
const encNotice = await P().locator(".notice").last().innerText();
check("panel mentions only the problem (the unlinked creature), not what was added", !/Added/.test(encNotice) && /Mystery Beast placed unlinked/.test(encNotice), encNotice);
// choosing an image later swaps it in, keeping what the token holds
const plainSection = () => P().locator("details.sec[data-sec='plain-tokens']");
check("the creatures with plain tokens are listed", JSON.stringify(await plainSection().locator(".tok-name").allTextContents()) === '["Hobgoblin","Mystery Beast"]');
await page.evaluate(([id, k]) => host.editItems((items) => { items.find((i) => i.id === id).metadata[k].hp = 9; }), [hob.id, "com.gizmo73.obsidian-bestiary/creature"]);
await nextPicks([asset("Hobgoblin"), asset("Strange Thing")]);
await plainSection().locator("summary").click();
await plainSection().locator(".tok-several").click();
await page.waitForTimeout(700);
await P().locator("body").screenshot({ path: join(tmp, "panel-plain-tokens.png") });
await plainSection().locator(".spare-for").selectOption({ label: "Mystery Beast (no image)" });
await page.waitForTimeout(700);
const hobNow = (await byImage("Hobgoblin"))[0];
const beastNow = (await byImage("Strange Thing"))[0];
check("an image chosen later goes into the same token: HP, place, size and hiding stay", hobNow?.id === hob.id && hobNow.metadata["com.gizmo73.obsidian-bestiary/creature"].hp === 9 && hobNow.scale.x === 2 && hobNow.visible === false && JSON.stringify(hobNow.position) === JSON.stringify(hob.position), JSON.stringify(hobNow?.metadata));
check("...also for one that isn't in the bestiary", beastNow?.id === beast.id && (await plainSection().count()) === 0);
check("token images saved to the vault per creature", JSON.stringify(Object.keys(creatureArt).sort()) === '["Goblin","Hobgoblin","Mystery Beast"]');
const newcomerRows = (await rows()).filter((x) => newGoblins.some((g) => x.id === `t:${g.id}`));
check("hidden newcomers are in your turn order (unrolled) but held back", newcomerRows.length === 3 && newcomerRows.every((x) => x.cls.includes("held") && x.init === ""));
check("...and not in the players' list", !(await sceneMeta("order")).entries.some((e) => newcomerRows.some((x) => x.name === e.name)));
await page.evaluate((id) => host.editItems((items) => { items.find((i) => i.id === id).visible = true; }), newGoblins[0].id);
await page.waitForTimeout(500);
const afterReveal = (await rows()).filter((x) => newGoblins.some((g) => x.id === `t:${g.id}`));
check("revealing a token brings just that monster into the fight", !afterReveal.find((x) => x.id === `t:${newGoblins[0].id}`).cls.includes("held") && afterReveal.filter((x) => x.cls.includes("held")).length === 2, afterReveal.map((x) => x.cls).join(" | "));
await P().locator("#insert-encounter").click();
await page.waitForTimeout(600);
check("inserting again uses the saved images", (await byImage("Goblin Token")).length === 6 && (await byImage("Hobgoblin")).length === 2 && (await byImage(PLAIN)).length === 0);
await P().locator("body").screenshot({ path: join(tmp, "panel-encounters.png") });
check("delete button is a bin icon, not an ✕", (await P().locator("#remove-encounter svg").count()) === 1 && !/✕/.test(await P().locator("#remove-encounter").innerText()));
await P().locator("#remove-encounter").click();
await page.waitForTimeout(300);
check("first click only asks 'Delete?'", staged.length === 2 && /Delete\?/.test(await P().locator("#remove-encounter").innerText()));
await P().locator("#remove-encounter").click();
await page.waitForTimeout(400);
const optsAfter = await P().locator("#encounter option").allTextContents();
check("second click removes it from the list", staged.length === 1 && JSON.stringify(optsAfter) === '["Orcs and Giant"]', JSON.stringify({ staged: staged.length, optsAfter }));

// A stand-in (a token changed from another creature) doesn't teach its picture to the new creature;
// an ordinary linked token does.
{
  const KEY = "com.gizmo73.obsidian-bestiary/creature";
  const bugbears = () => page.evaluate((k) => host.state.items.filter((i) => i.metadata[k]?.name === "Bugbear").map((i) => i.id), KEY);
  const clearBugbears = async () => {
    await page.evaluate((k) => host.editItems((items) => items.splice(0, items.length, ...items.filter((i) => i.metadata[k]?.name !== "Bugbear"))), KEY);
    delete creatureArt.Bugbear;
    server.broadcast({ push: "encountersChanged" });
    await page.waitForTimeout(400);
  };
  const addBugbear = (reskin) => page.evaluate(([k, reskin]) => host.editItems((items) => {
    const src = items.find((i) => i.image?.url?.endsWith("/Goblin Token.png"));
    items.push({ ...JSON.parse(JSON.stringify(src)), id: "bug-clone", metadata: { [k]: { name: "Bugbear", hp: 27, maxHp: 27, ac: 16, init: 2, n: 1, ...(reskin ? { reskin: true } : {}) } } });
  }), [KEY, reskin]);
  const insertOrcs = async () => {
    await P().locator("#insert-encounter").click();
    await page.waitForTimeout(700);
    return (await byImage(PLAIN)).filter((i) => i.name === "Bugbear").length;
  };
  await addBugbear(false);
  const unknown = await insertOrcs();
  check("an ordinary linked token teaches its picture, saved for the creature", unknown === 0 && creatureArt.Bugbear?.image.url.endsWith("/Goblin Token.png"), `${unknown} plain`);
  await clearBugbears();
  await addBugbear(true);
  await insertOrcs();
  check("a stand-in doesn't", !creatureArt.Bugbear, JSON.stringify(creatureArt.Bugbear));
  await clearBugbears();
}

// "Add to Owlbear" from a statblock in Obsidian
await P().locator("#max-hp").check(); // Goblin 2d6 -> 12 instead of the average 7
const goblinCount = (await goblinsOnMap()).length;
server.broadcast({ push: "addCreature", name: "Goblin" });
await page.waitForTimeout(700);
const all = await goblinsOnMap();
const added = all.filter((g) => !newGoblins.some((n) => n.id === g.id)).at(-1);
check("Add to Owlbear: one hidden, linked, numbered goblin from the saved image", all.length === goblinCount + 1 && added.visible === false && added.image?.url?.endsWith("/Goblin Token.png") && added.metadata["com.gizmo73.obsidian-bestiary/creature"].n === Math.max(...all.map((g) => g.metadata["com.gizmo73.obsidian-bestiary/creature"].n)));
check("Max HP: the new goblin starts on its highest possible HP", added.metadata["com.gizmo73.obsidian-bestiary/creature"].hp === 12 && added.metadata["com.gizmo73.obsidian-bestiary/creature"].maxHp === 12, JSON.stringify(added.metadata["com.gizmo73.obsidian-bestiary/creature"]));
await P().locator("#max-hp").uncheck();
check("Owlbear shows a notification", /Added Goblin \(hidden\)/.test((await page.evaluate(() => host.state.notifications.at(-1)?.message)) ?? ""));

// ------------------------------------------------------------ a failed handshake retries by itself
{
  const before = hellos;
  failHellos = 1;
  await P().locator("#reconnect").click();
  await page.waitForTimeout(500);
  check("a failed hello shows offline, with a banner saying what to do", (await P().locator(".conn.fail").count()) === 1 && /Is Obsidian open/.test((await P().locator(".banner").innerText().catch(() => "")) ?? ""));
  await P().waitForSelector(".conn.ok", { timeout: 8000 }).catch(() => undefined);
  check("...then retries on its own and reconnects", (await P().locator(".conn.ok").count()) === 1 && hellos - before === 2 && (await P().locator(".banner").count()) === 0, `${hellos - before} hellos`);
}

// ------------------------------------------------------------ skull and bin on the map
{
  const monsterRows = () => P().locator("ol.order li.monster");
  const target = P().locator("ol.order li.monster:not(.held)").last();
  const rowId = await target.getAttribute("data-id");
  const tokenId = rowId.replace(/^t:/, "");
  const token = () => page.evaluate((id) => { const i = host.state.items.find((x) => x.id === id); return i ? { visible: i.visible } : null; }, tokenId);
  const rowsBefore = await P().locator("ol.order li").count();
  await P().locator(`li[data-id='${rowId}'] .skull`).click();
  await page.waitForTimeout(400);
  check("skull: the token is hidden on the map and the row greys out", (await token())?.visible === false && /held/.test((await P().locator(`li[data-id='${rowId}']`).getAttribute("class")) ?? ""));
  check("skull: it's out of the players' list", !(await page.evaluate(() => JSON.stringify(host.state.sceneMeta["com.gizmo73.obsidian-bestiary/order"] ?? ""))).includes('"active":true,"x"'));
  await P().locator(`li[data-id='${rowId}'] .hold`).click();
  await page.waitForTimeout(400);
  check("...and the eye brings the same token back into the fight", (await token())?.visible === true && !/held/.test((await P().locator(`li[data-id='${rowId}']`).getAttribute("class")) ?? ""));
  await P().locator(`li[data-id='${rowId}'] .remove`).click();
  await page.waitForTimeout(200);
  check("bin on a map asks twice before deleting the token", (await token()) !== null);
  await P().locator(`li[data-id='${rowId}'] .remove`).click();
  await page.waitForTimeout(400);
  check("bin: removed from combat and the token is deleted", (await token()) === null && (await P().locator("ol.order li").count()) === rowsBefore - 1);
}

// ------------------------------------------------------------ bring a skulled token back; add a creature on the map
{
  const KEY = "com.gizmo73.obsidian-bestiary/creature";
  const target = P().locator("ol.order li.monster:not(.held)").last();
  const rowId = await target.getAttribute("data-id");
  const tokenId = rowId.replace(/^t:/, "");
  const tok = () => page.evaluate(([id, k]) => { const i = host.state.items.find((x) => x.id === id); return { visible: i.visible, hp: i.metadata[k].hp, maxHp: i.metadata[k].maxHp }; }, [tokenId, KEY]);
  await page.evaluate(([id, k]) => host.editItems((items) => { const c = items.find((x) => x.id === id).metadata[k]; c.hp = 1; }), [tokenId, KEY]);
  await page.waitForTimeout(300);
  await P().locator(`li[data-id='${rowId}'] .skull`).click();
  await page.waitForTimeout(400);
  await P().locator(`li[data-id='${rowId}'] .revive`).click();
  check("bring back asks: full HP or keep HP", (await P().locator(`li[data-id='${rowId}'] .revive-full`).count()) === 1 && (await P().locator(`li[data-id='${rowId}'] .revive-keep`).count()) === 1);
  await P().locator(`li[data-id='${rowId}'] .revive-keep`).click();
  await page.waitForTimeout(400);
  const kept = await tok();
  check("keep HP: back on the map and in the fight with the HP it had", kept.visible === true && kept.hp === 1 && !/held/.test((await P().locator(`li[data-id='${rowId}']`).getAttribute("class")) ?? ""), JSON.stringify(kept));
  await P().locator(`li[data-id='${rowId}'] .skull`).click();
  await page.waitForTimeout(400);
  await P().locator(`li[data-id='${rowId}'] .revive`).click();
  await P().locator(`li[data-id='${rowId}'] .revive-full`).click();
  await page.waitForTimeout(400);
  const full = await tok();
  check("full HP: back at maximum", full.visible === true && full.hp === full.maxHp, JSON.stringify(full));

  // A token deleted in Owlbear itself keeps its records during the fight, so Owlbear's undo brings it back whole.
  await P().locator(`li[data-id='${rowId}'] .skull`).click();
  await page.waitForTimeout(300);
  const gone = await page.evaluate((id) => { const i = host.state.items.find((x) => x.id === id); host.state.items = host.state.items.filter((x) => x.id !== id); host.editItems(() => undefined); return JSON.parse(JSON.stringify(i)); }, tokenId);
  await page.waitForTimeout(700);
  const rec = await page.evaluate((k) => JSON.stringify(host.state.sceneMeta[k] ?? {}), "com.gizmo73.obsidian-bestiary/combat");
  check("a deleted token's marks stay during the fight (undo-safe)", rec.includes(rowId), rec.slice(0, 160));
  await page.evaluate((item) => host.editItems((items) => items.push(item)), gone); // what Owlbear's undo does
  await page.waitForTimeout(700);
  const back = await page.evaluate(([id, k]) => host.state.items.find((x) => x.id === id)?.metadata[k]?.hp, [tokenId, KEY]);
  check("undo brings the token back with its HP, still marked downed", back === full.hp && /held/.test((await P().locator(`li[data-id='${rowId}']`).getAttribute("class")) ?? ""), String(back));
  await P().locator(`li[data-id='${rowId}'] .revive`).click();
  await P().locator(`li[data-id='${rowId}'] .revive-keep`).click();
  await page.waitForTimeout(400);

  const before = await page.evaluate(() => host.state.items.length);
  await P().locator("#add-search").fill("Goblin");
  await P().locator("#add-count").fill("2");
  await P().locator("#add-go").click();
  await page.waitForTimeout(800);
  const fresh = await page.evaluate(([k, n]) => host.state.items.slice(n).map((i) => ({ visible: i.visible, linked: i.metadata[k]?.name })), [KEY, before]);
  check("Add creature on the map: two hidden, linked goblins, like an encounter insert", fresh.length === 2 && fresh.every((f) => f.visible === false && f.linked === "Goblin"), JSON.stringify(fresh));
  check("...and say nothing when all went well", (await P().locator(".notice").count()) === 0);
}

// ------------------------------------------------------------ theatre of the mind
{
  const ROOM = "com.gizmo73.obsidian-bestiary";
  const room = () => page.evaluate((k) => JSON.parse(JSON.stringify(host.state.roomMeta[k] ?? null)), `${ROOM}/theatre`);
  const roomOrder = () => page.evaluate((k) => JSON.parse(JSON.stringify(host.state.roomMeta[k] ?? null)), `${ROOM}/theatre-order`);
  const rows = () => P().locator("ol.order li");
  const addCreature = async (name, count = 1) => {
    await P().locator("#add-search").fill(name);
    await P().locator("#add-count").fill(String(count));
    await P().locator("#add-go").click();
    await page.waitForTimeout(250);
  };
  const itemsBefore = await page.evaluate(() => host.state.items.length);

  const ringKey = `${ROOM}/turn-ring`;
  check("map tab: the active token has its ring", (await page.evaluate((k) => host.state.local.filter((i) => i.metadata[k]).length, ringKey)) > 0);
  const swords = async () => [await P().locator("#tab-map .fighting").count(), await P().locator("#tab-theatre .fighting").count()].join();
  check("a running map fight puts crossed swords on the Map tab only", (await swords()) === "1,0", await swords());
  // Only one fight runs at a time: a map fight in progress blocks starting one in Theatre.
  await P().locator("#roll").click();
  await page.waitForTimeout(300);
  await P().locator("#next").click();
  await page.waitForTimeout(300);
  await P().locator("#tab-theatre").click();
  await page.waitForTimeout(300);
  await P().locator("#next").click();
  await page.waitForTimeout(300);
  check("Theatre won't start while the Map fight is running, and says why", /Map fight hasn't ended/.test(await P().locator(".error").innerText()) && (await room())?.combat.round === 0, await P().locator(".error").innerText().catch(() => ""));
  await P().locator("#tab-map").click();
  await P().locator("#end").click();
  await P().locator("#end").click();
  await page.waitForTimeout(400);
  await P().locator("#tab-theatre").click();
  await page.waitForTimeout(300);
  check("no swords once it's ended", (await swords()) === "0,0", await swords());
  check("theatre mode: the map's tokens leave the list, and the room remembers the mode", (await rows().count()) === 0 && (await room())?.active === true);

  await addCreature("Goblin", 2);
  await P().locator("#add-search").fill("hobg");
  await P().locator("#add-search").press("Enter");
  await page.waitForTimeout(250);
  check("add box: a partial name is completed to the best match first, nothing added yet", (await P().locator("#add-search").inputValue()) === "Hobgoblin" && (await rows().count()) === 2);
  await P().locator("#add-search").press("Enter");
  await page.waitForTimeout(250);
  check("add creatures from the bestiary: two goblins and a hobgoblin, no tokens needed", (await rows().count()) === 3 && (await room())?.combatants.length === 3, String(await rows().count()));
  check("adding a creature never touches the map", (await page.evaluate(() => host.state.items.length)) === itemsBefore);

  await rows().nth(0).locator(".more").click();
  await P().locator(".name-input").fill("Cultist");
  await P().locator(".name-input").press("Enter");
  await page.waitForTimeout(250);
  const listNames = () => P().locator("ol.order li.monster .name").allInnerTexts();
  check("rename: the list shows the name, and the other goblin loses its number", (await listNames()).sort().join() === "Cultist,Goblin,Hobgoblin", String(await listNames()));
  check("...with its statblock in the tooltip", /statblock: Goblin/.test(await P().locator(".name", { hasText: "Cultist" }).getAttribute("title")));

  await P().locator("#roll").click();
  await page.waitForTimeout(250);
  check("players are sent nothing while the GM sets up", (await roomOrder())?.entries.length === 0, JSON.stringify(await roomOrder()));
  await P().locator("#next").click();
  await page.waitForTimeout(300);
  check("a running theatre fight puts them on the Theatre tab only", (await swords()) === "0,1", await swords());
  // A fight left running is marked after a restart, also from the other tab.
  await P().locator("#tab-map").click();
  await page.waitForTimeout(250);
  await page.evaluate(() => host.open("popover", "popover.html", 360, 560));
  await page.waitForTimeout(600);
  check("...still there after reopening the panel, seen from the other tab, saying what to do", (await swords()) === "0,1" && (await P().locator("#tab-map.on").count()) === 1 && /press End/.test(await P().locator("#tab-theatre").getAttribute("title")), await swords());
  await P().locator(".tabs").screenshot({ path: join(tmp, "tabs-fighting.png") });
  await P().locator("#tab-theatre").click();
  await page.waitForTimeout(300);
  const seen = await roomOrder();
  check("players' list: the same names as the GM's, no HP", seen?.active === true && seen.entries.map((e) => e.name).sort().join() === "Cultist,Goblin,Hobgoblin" && !JSON.stringify(seen).match(/\d+\/\d+/), JSON.stringify(seen));

  await P().locator("#lair").click();
  await page.waitForTimeout(300);
  check("lair action: a row at count 20 that players see", (await P().locator("ol.order li.event input.init").inputValue()) === "20" && (await roomOrder())?.entries.some((e) => e.name === "Lair action"), JSON.stringify(await roomOrder()));
  await P().locator("ol.order li.event .remove").click();
  await page.waitForTimeout(300);
  check("...and the bin takes it away again", (await P().locator("ol.order li.event").count()) === 0 && (await roomOrder())?.entries.every((e) => e.name !== "Lair action"));

  const bossId = await rows().nth(2).getAttribute("data-id");
  const boss = P().locator(`ol.order li[data-id='${bossId}']`);
  await boss.locator(".more").click();
  await boss.locator(".twice").check();
  await page.waitForTimeout(300);
  const twiceRows = await P().locator("ol.order li").evaluateAll((lis) => lis.map((l) => `${l.querySelector(".name").textContent}:${l.querySelector("input.init").value}`));
  check("acts twice: the same creature at counts 20 and 10", twiceRows.some((r) => /:20$/.test(r)) && twiceRows.some((r) => /\(2nd turn\):10$/.test(r)), twiceRows.join(" | "));
  check("...and players see it twice", (await roomOrder())?.entries.filter((e) => e.name === "Hobgoblin").length === 2, JSON.stringify(await roomOrder()));
  await boss.locator(".twice").uncheck();
  await page.waitForTimeout(300);
  check("...switching it off brings back its own roll", (await P().locator("ol.order li.repeat").count()) === 0);

  await rows().nth(1).locator(".chip").click();
  await P().locator(".hp-input").fill("=0");
  await P().locator(".hp-input").press("Enter");
  await page.waitForTimeout(300);
  check("0 HP doesn't grey a creature out or drop it from the players' list", !(await rows().nth(1).getAttribute("class"))?.includes("held") && (await roomOrder())?.entries.length === 3, JSON.stringify(await roomOrder()));
  check("the creature's statblock opens from the HP chip", shown.at(-1) === "Goblin", String(shown.at(-1)));

  check("theatre: encounters are added to the list, not placed (no tokens to choose there)", /Add/.test(await P().locator("#insert-encounter").innerText()) && (await P().locator("details.sec[data-sec='encounters'] .tok").count()) === 0);
  check("theatre ignores the map: no turn ring while it's on", (await page.evaluate((k) => host.state.local.filter((i) => i.metadata[k]).length, `${ROOM}/turn-ring`)) === 0);
  const showsBefore = shown.length;
  await page.evaluate(() => host.select(["kuo"]));
  await page.waitForTimeout(500);
  check("theatre ignores the map: selecting a token opens no statblock", shown.length === showsBefore);

  await rows().nth(0).locator(".skull").click();
  await page.waitForTimeout(250);
  check("theatre skull: held back and out of the players' list", /held/.test((await rows().nth(0).getAttribute("class")) ?? "") && !(await roomOrder())?.entries.some((e) => e.name === "Cultist"), JSON.stringify(await roomOrder()));

  await rows().nth(0).locator(".revive").click();
  check("theatre bring back also asks", (await rows().nth(0).locator(".revive-full").count()) === 1);
  await rows().nth(0).locator(".revive-full").click();
  await page.waitForTimeout(250);
  check("...full HP restores it and puts it back in the players' list", (await room())?.combatants[0].hp === (await room())?.combatants[0].maxHp && (await roomOrder())?.entries.some((e) => e.name === "Cultist"), JSON.stringify(await roomOrder()));

  await rows().nth(2).locator(".remove").click();
  await page.waitForTimeout(250);
  check("remove button takes a row out of the fight", (await rows().count()) === 2 && (await room())?.combatants.length === 2);

  await P().locator("#end").click();
  await P().locator("#end").click();
  await page.waitForTimeout(300);
  check("ending a Theatre fight clears the list", (await rows().count()) === 0 && (await room())?.combatants.length === 0 && (await room())?.combat.round === 0);
  await addCreature("Goblin", 2);
  await P().locator("#clear-theatre").click();
  await P().locator("#clear-theatre").click();
  await page.waitForTimeout(250);
  check("Clear list (two clicks) empties it", (await rows().count()) === 0 && (await room())?.combatants.length === 0);
  await P().locator("body").screenshot({ path: join(tmp, "panel-theatre.png") });

  // "Add to Owlbear" on a statblock follows the tab, and doesn't need a map.
  const note = () => page.evaluate(() => host.state.notifications.at(-1)?.message ?? "");
  server.broadcast({ push: "addCreature", name: "Goblin" });
  server.broadcast({ push: "addCreature", name: "Goblin" });
  await page.waitForTimeout(500);
  check("Add to Owlbear on the Theatre tab: into the list (two quick ones both count), nothing on the map", (await rows().count()) === 2 && (await room())?.combatants.map((c) => c.n).join() === "1,2" && (await page.evaluate(() => host.state.items.length)) === itemsBefore && /Added Goblin to the Theatre list/.test(await note()), await note());
  await P().locator("#tab-map").click();
  await page.waitForTimeout(300);
  await page.evaluate(() => { host.state.noScene = true; });
  server.broadcast({ push: "addCreature", name: "Goblin" });
  await page.waitForTimeout(500);
  check("Add to Owlbear with no map open: into the Theatre list, and says so", (await room())?.combatants.length === 3 && (await room())?.active === false && (await page.evaluate(() => host.state.items.length)) === itemsBefore && /No map is open, so Goblin went in the Theatre list/.test(await note()), await note());
  server.broadcast({ push: "addCreature", name: "Nobody Knows" });
  await page.waitForTimeout(400);
  check("...an unknown creature is reported", (await room())?.combatants.length === 3 && /isn't in your bestiary/.test(await note()), await note());
  await page.evaluate(() => { host.state.noScene = false; });
  await P().locator("#tab-theatre").click();
  await page.waitForTimeout(300);
  check("...and the list shows them all on the Theatre tab", (await rows().count()) === 3);
  await P().locator("#clear-theatre").click();
  await P().locator("#clear-theatre").click();
  await page.waitForTimeout(250);

  await P().locator("#tab-map").click();
  await page.waitForTimeout(300);
  check("leaving theatre mode brings the map's order back, untouched", (await rows().count()) > 0 && (await page.evaluate(() => host.state.items.length)) === itemsBefore && (await roomOrder())?.active === false);

  // Move a Theatre fight onto the open map: tokens with their HP, the round and initiative, theatre cleared.
  {
    const goblinIds = () => page.evaluate((k) => host.state.items.filter((i) => i.metadata[k]?.name === "Goblin").map((i) => i.id), `${ROOM}/creature`);
    const knownGoblins = new Set(await goblinIds());
    await P().locator("#tab-theatre").click();
    await page.waitForTimeout(300);
    check("Move to the map isn't offered on an empty Theatre list", (await P().locator("#transfer").count()) === 0);
    await addCreature("Goblin", 2);
    await P().locator("#roll").click();
    await page.waitForTimeout(250);
    await P().locator("#next").click();
    await page.waitForTimeout(300);
    await rows().nth(1).locator(".chip").click();
    await P().locator(".hp-input").fill("=3");
    await P().locator(".hp-input").press("Enter");
    await page.waitForTimeout(300);
    await rows().nth(0).locator(".more").click();
    await P().locator(".name-input").fill("Cultist");
    await P().locator(".name-input").press("Enter");
    await page.waitForTimeout(300);
    const turnBefore = (await room())?.combat.turn;
    await P().locator("#transfer").click();
    check("Move to the map asks first, and nothing has moved yet", /Move\?/.test(await P().locator("#transfer").innerText()) && (await room())?.combatants.length === 2);
    await P().locator("#transfer").click();
    await page.waitForTimeout(900);
    const fresh = (await goblinIds()).filter((id) => !knownGoblins.has(id));
    const tokens = await page.evaluate((ids) => host.state.items.filter((i) => ids.includes(i.id)).map((i) => ({ id: i.id, visible: i.visible, c: i.metadata["com.gizmo73.obsidian-bestiary/creature"] })), fresh);
    check("transfer: two visible, linked goblin tokens arrive with their HP", tokens.length === 2 && tokens.every((t) => t.visible) && tokens.map((t) => t.c.hp).sort((a, b) => a - b)[0] === 3 && tokens.every((t) => t.c.maxHp > 3), JSON.stringify(tokens));
    const plates = await page.evaluate((ids) => host.state.items.filter((i) => ids.includes(i.id)).map((i) => i.text?.plainText ?? ""), fresh);
    check("transfer: name plates keep the names players saw", plates.some((p) => /^Cultist \d+$/.test(p)) && plates.some((p) => /^Goblin \d+$/.test(p)), JSON.stringify(plates));
    const combat = await sceneMeta("combat");
    check("transfer: the round and every initiative follow the new tokens", combat?.round === 1 && fresh.every((id) => typeof combat.init[`t:${id}`] === "number") && !Object.keys(combat.init).some((k) => /^t:c\d+$/.test(k)) && (turnBefore === null || fresh.some((id) => combat.turn === `t:${id}`) || !combat.turn?.startsWith("t:")), JSON.stringify(combat));
    check("transfer: the Theatre list is cleared and the Map tab is showing", (await room())?.combatants.length === 0 && (await room())?.active === false && (await P().locator("#tab-map.on").count()) === 1);
    // put the map back as it was for the checks that follow
    await P().locator("#end").click();
    await P().locator("#end").click();
    await page.waitForTimeout(300);
    for (const id of fresh) {
      await P().locator(`li[data-id='t:${id}'] .remove`).click();
      await P().locator(`li[data-id='t:${id}'] .remove`).click();
      await page.waitForTimeout(250);
    }
    check("...and the map is back to how it was", (await goblinIds()).every((id) => knownGoblins.has(id)));
  }
  // Theatre to map without choosing images: plain tokens, and the panel shows beforehand who gets one.
  {
    const holds = () => page.evaluate((k) => host.state.items.filter((i) => i.metadata[`${k}/creature`]?.name === "Kuo-Toa Whip" || i.metadata[`${k}/pc`]?.name === "Ann").map((i) => ({ id: i.id, file: i.image?.url?.split("/").pop(), visible: i.visible, plate: i.text?.plainText, hp: i.metadata[`${k}/creature`]?.hp })), ROOM);
    await page.evaluate((k) => {
      const t = host.state.roomMeta[k];
      host.state.roomMeta[k] = { ...t, rev: t.rev + 1, pcs: ["Ann"] };
    }, `${ROOM}/theatre`);
    await page.evaluate(() => host.open("popover", "popover.html", 360, 560));
    await page.waitForTimeout(600);
    await P().locator("#tab-theatre").click();
    await page.waitForTimeout(300);
    await addCreature("Kuo-Toa Whip", 2);
    await addCreature("Goblin");
    const fight = P().locator("details.sec[data-sec='tokens']");
    check("theatre: the panel shows whose tokens are missing, one row per creature", /2 without an image/.test((await fight.locator("summary").textContent()) ?? "") && JSON.stringify(await fight.locator(".tok-name").allTextContents()) === '["Ann","Kuo-Toa Whip","Goblin"]', (await fight.textContent())?.replace(/\s+/g, " "));
    await fight.locator("summary").click();
    await P().locator("body").screenshot({ path: join(tmp, "panel-theatre-tokens.png") });
    const calls = await pickerCount();
    await P().locator("#transfer").click();
    await P().locator("#transfer").click();
    await page.waitForTimeout(900);
    const moved = await holds();
    check("theatre: everyone moves without images, as plain tokens, and no picker opens", (await pickerCount()) === calls && moved.length === 3 && moved.every((t) => t.file === `${PLAIN}.png` && t.visible) && (await room())?.active === false && (await room())?.combatants.length === 0, JSON.stringify(moved));
    check("...with their name and number on the plate", JSON.stringify(moved.map((t) => t.plate).sort()) === '["Ann","Kuo-Toa Whip 1","Kuo-Toa Whip 2"]', JSON.stringify(moved.map((t) => t.plate)));

    // the "Add creature" box shows the creature's token too, and choosing one there dresses those on the map
    await P().locator("#add-search").fill("Kuo-Toa W");
    check("Add creature: no token row until the name is whole", (await P().locator("#add-token .tok").count()) === 0);
    await P().locator("#add-search").fill("Kuo-Toa Whip");
    await nextPicks([asset("whip")]);
    await P().locator("#add-token .thumb").click();
    await page.waitForTimeout(700);
    const dressed = (await holds()).filter((t) => t.hp !== undefined);
    check("Add creature: an image chosen there goes to every plain token of that creature", dressed.length === 2 && dressed.every((t) => t.file === "whip.png" && moved.some((m) => m.id === t.id && m.hp === t.hp)), JSON.stringify(dressed));
    check("...and the name typed stays", (await P().locator("#add-search").inputValue()) === "Kuo-Toa Whip" && (await P().locator("#add-token img").count()) === 1);
    await P().locator("#add-go").click();
    await page.waitForTimeout(600);
    check("...so Add places it with that image", (await holds()).filter((t) => t.file === "whip.png").length === 3 && (await P().locator("#add-search").inputValue()) === "");

    // "Add to Owlbear" from Obsidian doesn't stop for an image either
    server.broadcast({ push: "addCreature", name: "Adult Red Dragon" });
    await page.waitForTimeout(700);
    const dragon = await page.evaluate((k) => host.state.items.find((i) => i.metadata[k]?.name === "Adult Red Dragon"), `${ROOM}/creature`);
    check("Add to Owlbear without an image: a plain token, and says where to choose one", dragon?.image.url.endsWith(`/${PLAIN}.png`) && dragon.visible === false && /no image chosen for Adult Red Dragon yet/.test(await note()) && (await pickerCount()) === calls + 1, await note());
    await page.evaluate((k) => host.editItems((items) => items.splice(0, items.length, ...items.filter((i) => !/Whip|Dragon/.test(i.metadata[`${k}/creature`]?.name ?? "") && i.metadata[`${k}/pc`]?.name !== "Ann"))), ROOM);
    await page.waitForTimeout(300);
  }
  // the map fight for the player checks below (the guard test above ended the earlier one)
  await setInit("p:berald", 20);
  await P().locator("#roll").click();
  await page.waitForTimeout(300);
  await P().locator("#next").click();
  await page.waitForTimeout(400);
}

// ------------------------------------------------------------ panel width
{
  const width = () => page.evaluate(() => document.querySelector("iframe[name=popover]").clientWidth);
  const reopen = async () => {
    await page.evaluate(() => { host.close("popover"); host.state.actionWidth = null; });
    await page.evaluate(() => host.open("background", "background.html", 0, 0));
    await page.waitForTimeout(400);
    const before = await page.evaluate(() => host.state.actionWidth);
    await page.evaluate((w) => host.open("popover", "popover.html", w, 560), before ?? 360);
    await page.waitForTimeout(500);
    return before;
  };
  const drag = async (dx, release = true) => {
    const box = await P().locator(".resize").boundingBox();
    await page.mouse.move(box.x + 5, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 5 + dx, box.y + 200, { steps: 12 });
    if (release) await page.mouse.up();
    await page.waitForTimeout(250);
  };
  check("panel starts at its smallest width", (await width()) === 360, String(await width()));
  await drag(180);
  check("dragging the edge widens the panel by as much as the pointer moved", (await width()) === 540, String(await width()));
  await P().locator("body").screenshot({ path: join(tmp, "panel-wide.png") });
  check("a reopened panel keeps its width, set before it opens", (await reopen()) === 540 && (await width()) === 540, String(await width()));
  await page.mouse.move(700, 400);
  await page.waitForTimeout(100);
  check("moving the pointer without dragging does nothing", (await width()) === 540);
  await drag(-400);
  check("it can't get narrower than before", (await width()) === 360, String(await width()));
  await drag(900);
  check("it can't get wider than the window", (await width()) === 968, String(await width()));
  await page.evaluate(() => (host.state.viewportWidth = 700));
  await reopen();
  const small = await width();
  await page.evaluate(() => (host.state.viewportWidth = 1000));
  await reopen();
  check("a small window narrows it only while it's small", small === 668 && (await width()) === 968, `${small}, ${await width()}`);
  await P().locator(".resize").dblclick();
  await page.waitForTimeout(250);
  check("double-clicking the edge resets it", (await width()) === 360, String(await width()));
  await P().locator(".resize").press("ArrowRight");
  await page.waitForTimeout(150);
  await P().locator(".resize").press("ArrowRight");
  await page.waitForTimeout(150);
  await P().locator(".resize").press("ArrowLeft");
  await page.waitForTimeout(150);
  check("arrow keys change it too", (await width()) === 380, String(await width()));
  await P().locator(".resize").dblclick();
  await page.waitForTimeout(250);
  // A panel centred under its icon grows on both sides; the edge still follows the pointer,
  // ending no further from it than the handle is wide.
  await page.evaluate(() => (document.getElementById("frames").style.textAlign = "center"));
  await drag(100);
  check("the edge follows the pointer in a centred panel", Math.abs((await width()) - 560) / 2 <= 10, String(await width()));
  await page.evaluate(() => (document.getElementById("frames").style.textAlign = ""));
  await P().locator(".resize").dblclick();
  await page.waitForTimeout(250);
}

// ------------------------------------------------------------ 10. players
await page.evaluate(() => { host.state.role = "PLAYER"; host.state.local = []; });
await page.evaluate(() => host.open("background", "background.html", 0, 0));
await page.evaluate(() => host.open("popover", "popover.html", 360, 320));
await page.waitForTimeout(800);
const playerText = await P().locator("body").innerText();
check("player panel shows the order without HP", /Initiative/.test(playerText) && /Berald/.test(playerText) && !/\d+\/\d+/.test(playerText) && (await P().locator(".hps, input, select, button").count()) === 0, playerText.replace(/\s+/g, " "));
check("player gets no local labels or rings", (await page.evaluate(() => host.state.local.length)) === 0);
await P().locator("body").screenshot({ path: join(tmp, "panel-player.png") });

// A theatre fight shows players the same names-only list, from the room.
await page.evaluate(() => { host.state.roomMeta["com.gizmo73.obsidian-bestiary/theatre-order"] = { active: false, round: 1, entries: [{ name: "Cultist", active: true }, { name: "Berald", active: false }] }; });
await page.evaluate(() => host.open("popover", "popover.html", 360, 320));
await page.waitForTimeout(800);
const theatreText = await P().locator("body").innerText();
check("player panel shows a running theatre fight (even with the GM on the Map tab), names only", /Cultist/.test(theatreText) && /Berald/.test(theatreText) && !/\d+\/\d+|Goblin/.test(theatreText), theatreText.replace(/\s+/g, " "));

// Nothing before the start, on the map either.
await page.evaluate(() => { const set = (k, v) => { k["com.gizmo73.obsidian-bestiary/" + v] = { round: 0, entries: [{ name: "Ambusher", active: false }] }; }; set(host.state.roomMeta, "theatre-order"); set(host.state.sceneMeta, "order"); });
await page.evaluate(() => host.open("popover", "popover.html", 360, 320));
await page.waitForTimeout(800);
check("players see no list until the fight starts", /No turn order yet/.test(await P().locator("body").innerText()), await P().locator("body").innerText());

// No source-level mix-ups leaked into the panel's wording (e.g. a variable name in the text).
{
  const { readdirSync, readFileSync } = await import("node:fs");
  const files = [join(root, "src/extension/popover.ts"), ...readdirSync(join(root, "src/extension/panel")).map((f) => join(root, "src/extension/panel", f))];
  const leaks = files.flatMap((f) => {
    let flat = readFileSync(f, "utf8");
    for (let i = 0; i < 4; i++) flat = flat.replace(/\$\{[^${}]*\}/g, "");
    return (flat.match(/`[^`]*`|"[^"\n]*"|'[^'\n]*'/g) ?? []).filter((lit) => /\bui\.\w/.test(lit));
  });
  check("panel text has no stray code in it", leaks.length === 0, leaks.slice(0, 2).join(" | "));
}

const badWrites = await page.evaluate(() => host.state.metadataErrors);
check("no write ever sent undefined/null metadata (which crashes Owlbear)", badWrites.length === 0, badWrites.slice(0, 3).join("; "));
const unhandled = await page.evaluate(() => host.state.log.filter((l) => l.startsWith("UNHANDLED")));
if (unhandled.length) console.log("INFO  unhandled SDK calls:", [...new Set(unhandled)].join(", "));

await browser.close();
await server.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
