// The built plugin (dist/, run `npm run build` first) drawing statblocks: headless Chromium with a
// stand-in Obsidian (test/obsidian-app.ts). Covers taking over from Fantasy Statblocks, layout IDs and
// backups, the Creature pane, renamed creatures, mobile, and the real WebSocket server.
// Run: node test/statblocks.mjs
import { build } from "esbuild";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist", "owlbear-bestiary-bridge");
const code = await readFile(join(dist, "main.js"), "utf8");
const css = await readFile(join(dist, "styles.css"), "utf8");
const app = (await build({ entryPoints: [join(root, "test", "obsidian-app.ts")], bundle: true, format: "iife", globalName: "ObsidianStub", write: false, logLevel: "warning" })).outputFiles[0].text;

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== "" ? `  (${typeof extra === "string" ? extra : JSON.stringify(extra)})` : ""}`);
  if (!ok) failures++;
};

// ------------------------------------------------------------ fixtures
const block = (id, type, properties, more = {}) => ({ type, id, properties, conditioned: true, ...more });
const oldLayout = {
  id: "shared000001", name: "My Layout", diceParsing: [], cssProperties: { ruleColor: "#3e0f8a" },
  blocks: [block("a1", "heading", ["name"], { size: 2 }), block("a2", "property", ["ac"], { display: "Armor Class" }), block("a3", "traits", ["actions"], { heading: "Actions" })],
};
const newLayout = { ...structuredClone(oldLayout), name: "New Layout" };
newLayout.blocks.push(block("a4", "text", ["tactics"], { heading: "Tactics", text: null }));
const fsData = {
  monsters: [["Saved Ogre", { name: "Saved Ogre", ac: 11, hp: 59, stats: [19, 8, 16, 5, 7, 7], cr: 2 }]],
  defaultLayouts: {}, layouts: [newLayout, oldLayout], default: "shared000001", useDice: false, renderDice: false, export: true,
  showAdvanced: true, version: { major: 4, minor: 10, patch: 3 }, paths: ["Creatures"], autoParse: true, disableSRD: true,
  tryToRenderLinks: true, debug: false, defaultLayoutsIntegrated: true, atomicWrite: false,
};
const FS_FILE = ".obsidian/plugins/obsidian-5e-statblocks/data.json";
const OUR_FILE = ".obsidian/plugins/owlbear-bestiary-bridge/data.json";
const note = (name, ac) => `---\nstatblock: inline\n---\n# Note\n\n\`\`\`statblock\nname: ${name}\nac: ${ac}\nhp: 20\nstats: [10, 14, 10, 10, 10, 10]\ntactics: "Hides."\nactions:\n  - name: Bite\n    desc: "See [[Prone]]."\n\`\`\`\n`;

const browser = await chromium.launch();
/** A page with the plugin loaded; `disk` is what's in the config folder. */
async function start({ mobile = false, disk = {}, enabled = [], notes = { "Creatures/Wolf.md": note("Wolf", 13) } } = {}) {
  const page = await browser.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.setContent("<!doctype html><html><head></head><body></body></html>");
  await page.evaluate((mobile) => { window.__notices = []; window.__platform = { isDesktopApp: !mobile, isDesktop: !mobile, isMobile: mobile, isMobileApp: mobile, isIosApp: mobile }; }, mobile);
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: app });
  await page.evaluate(async ({ code, disk, enabled, notes }) => {
    const anything = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : anything), apply: () => anything, construct: () => anything });
    window.__required = [];
    const require = (id) => {
      window.__required.push(id);
      if (id === "obsidian") return window.ObsidianStub;
      if (/^@(codemirror|lezer)\//.test(id)) return anything;
      throw new Error(`Cannot find module '${id}'`); // as on mobile
    };
    const module = { exports: {} };
    new Function("require", "module", "exports", code)(require, module, module.exports);
    window.__Plugin = module.exports.default;
    window.__restart = async (enabledNow = enabled) => {
      window.__plugin?.unload();
      const old = window.__app;
      const app = new window.ObsidianStub.App();
      if (old) for (const k of ["disk", "dirs"]) app[k] = old[k];
      else for (const [k, v] of Object.entries(disk)) app.disk.set(k, v);
      window.__app = app;
      app.plugins.enabledPlugins = new Set(enabledNow);
      for (const [k, v] of Object.entries(notes)) app.save(k, v);
      const p = (window.__plugin = new window.__Plugin(app, { id: "owlbear-bestiary-bridge", name: "Owlbear Bestiary Bridge", version: "test" }));

      if (window.__platform.isDesktopApp) p.startServer = async () => {}; // checked in Node, below
      p.load = function () { this._loaded = true; };
      p.load();
      await p.onload();
      const until = Date.now() + 5000;
      while (window.FantasyStatblocks && !window.FantasyStatblocks.isResolved() && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
      await new Promise((r) => setTimeout(r, 100));
    };
    await window.__restart();
  }, { code, disk, enabled, notes });
  return page;
}
const ours = (page) => page.evaluate((f) => JSON.parse(window.__app.disk.get(f)), OUR_FILE);
const backups = (page) => page.evaluate(() => [...window.__app.disk.keys()].filter((k) => k.startsWith("Statblock Backups/")).sort());
const wait = (page, ms = 250) => page.waitForTimeout(ms);
async function draw(page, source) {
  await page.evaluate(async (source) => {
    document.querySelector("#out")?.remove();
    const el = document.body.createDiv({ attr: { id: "out" } });
    const parent = window.__plugin;
    await window.__plugin.processors.statblock(source, el, { sourcePath: "Creatures/Wolf.md", addChild: (c) => parent.addChild(c) });
  }, source);
  await wait(page, 300);
  return page.evaluate(() => document.querySelector("#out").innerText);
}

// ------------------------------------------------------------ taking over
async function takeover() {
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) } });
  const data = await ours(page);
  const [a, b] = data.statblocks.layouts;
  check("first start copies Fantasy Statblocks' layouts, creatures and settings", data.statblocks.layouts.length === 2 && data.statblocks.monsters.length === 1 && data.statblocks.paths[0] === "Creatures" && data.importedFromFantasyStatblocks > 0);
  check("layouts sharing an ID get one each; the unnamed newer edit takes the name", a.id !== b.id && a.name === "My Layout" && a.blocks.length === 4 && b.name === "My Layout (old)" && data.statblocks.default === a.id, data.statblocks.layouts.map((l) => [l.id, l.name]));
  check("...and says so", await page.evaluate(() => window.__notices.some((n) => /Imported from Fantasy Statblocks: 2 layouts and 1 saved creature\./.test(n) && /My Layout \(old\)/.test(n))));
  check("Fantasy Statblocks' own file is left as it was", (await page.evaluate((f) => window.__app.disk.get(f), FS_FILE)) === JSON.stringify(fsData));
  const saved = await backups(page);
  const original = await page.evaluate((f) => JSON.parse(window.__app.disk.get(f)), saved.find((f) => /before-import/.test(f)));
  check("the layouts are backed up as found, and again as repaired", saved.length === 2 && original.layouts[0].name === "New Layout" && saved.some((f) => /startup/.test(f)), saved);

  const text = await draw(page, 'name: Wolf\nac: 13\nlayout: My Layout\ntactics: "Hides."\nactions:\n  - name: Bite\n    desc: "See [[Prone]]."\n');
  check("a statblock is drawn, by layout name, with the newer layout", /Wolf/.test(text) && /Armor Class\s*13/.test(text) && /Bite/.test(text) && /Tactics/.test(text), text);
  check("...with its wikilinks", (await page.locator("#out a.internal-link").innerText()) === "Prone");
  const old = await draw(page, "name: Wolf\nac: 13\nlayout: My Layout (old)\ntactics: Hides.\n");
  check("a layout with brackets in its name works, and is drawn separately", /Wolf/.test(old) && !/Tactics/.test(old), old);
  check("...with its own colours", (await page.evaluate(() => getComputedStyle(document.querySelector("#out .statblock")).getPropertyValue("--statblock-rule-color").trim())) === "#3e0f8a");
  const names = await page.evaluate(() => window.FantasyStatblocks.getBestiaryNames());
  check("the bestiary holds notes and saved creatures", names.join() === "Saved Ogre,Wolf", names);
  await wait(page, 1500); // rebuilding is debounced
  check("Owlbear's index is built from it", (await page.evaluate(() => window.__plugin.index.map((e) => `${e.name} ${e.ac}`).join())) === "Saved Ogre 11,Wolf 13");

  await page.evaluate(() => window.__restart());
  const writes = await page.evaluate(async () => {
    const save = window.ObsidianStub.Plugin.prototype.saveData;
    let n = 0;
    window.ObsidianStub.Plugin.prototype.saveData = function (d) { n++; return save.call(this, d); };
    await window.__restart();
    window.ObsidianStub.Plugin.prototype.saveData = save;
    return n;
  });
  check("starting up doesn't rewrite the settings file", writes === 0, String(writes));
  await page.evaluate(async (f) => { // another device renames a layout and adds a party
    const d = JSON.parse(window.__app.disk.get(f));
    d.statblocks.layouts[0].name = "Synced";
    d.parties.push({ name: "Synced party", members: [] });
    window.__app.disk.set(f, JSON.stringify(d));
    await window.__plugin.onExternalSettingsChange();
  }, OUR_FILE);
  check("changes synced from another device are picked up", /Tactics/.test(await draw(page, "name: Wolf\nlayout: Synced\ntactics: Hides.\n")) && (await page.evaluate(() => window.__plugin.parties().parties.length)) === 1);
  check("the next start imports nothing again and adds no identical backup", (await ours(page)).statblocks.layouts.length === 2 && (await backups(page)).length === 2, await backups(page));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ settings: delete, copy, restore
async function settings() {
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) } });
  await page.evaluate(() => {
    const tab = (window.__tab = window.__plugin.tabs[0]);
    document.body.append(tab.containerEl);
    tab.display();
  });
  check("one settings tab with both halves", (await page.evaluate(() => window.__plugin.tabs.length)) === 1 && /Port/.test(await page.evaluate(() => window.__tab.containerEl.innerText)));
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  const row = (name) => page.locator(".setting-item").filter({ has: page.locator(".setting-item-name", { hasText: new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`) }) });
  check("both layouts are listed", (await row("My Layout").count()) === 1 && (await row("My Layout (old)").count()) === 1);
  check("creatures saved in settings are listed", /Saved Ogre/.test(await page.evaluate(() => window.__tab.containerEl.innerText)));

  const rows = () => page.evaluate(() => [...document.querySelectorAll(".statblock-settings .setting-item")].filter((r) => r.querySelector('[aria-label="Edit"]') && r.querySelector('[aria-label="Export as JSON"]')).map((r) => r.querySelector(".setting-item-name").innerText).join());
  check("built-in layouts aren't in the list", (await rows()) === "My Layout,My Layout (old)", await rows());
  const options = () => page.evaluate(() => [...document.querySelector(".statblock-settings select").options].map((o) => o.textContent).join());
  check("...nor offered as the default", (await options()) === "My Layout,My Layout (old)", await options());
  check("...but a note that names one still gets it", /Armor Class/.test(await draw(page, "name: Wolf\nac: 13\nlayout: Basic 5e Layout\ntactics: Hides.\n")) && (await page.locator("#out .basic-5e-layout").count()) === 1);
  await row("Built-in Layouts").getByRole("button", { name: "Browse" }).click();
  check("...and they can be added from the menu", (await page.locator(".modal .setting-item").count()) === 10);
  await page.locator(".modal .setting-item").filter({ hasText: "Basic 5e Layout" }).getByRole("button", { name: "Add" }).click();
  await wait(page);
  check("...which puts one in the list", (await rows()) === "Basic 5e Layout,My Layout,My Layout (old)" && (await page.locator(".modal .setting-item").count()) === 9, await rows());
  await page.evaluate(() => document.querySelector(".modal-container").remove());
  await row("Basic 5e Layout").getByLabel("Delete").click();
  await wait(page);
  check("...and deleting it hides it again", (await rows()) === "My Layout,My Layout (old)", await rows());

  await row("My Layout (old)").getByLabel("Delete").click();
  await wait(page);
  let data = (await ours(page)).statblocks;
  check("deleting one layout leaves the other", data.layouts.length === 1 && data.layouts[0].name === "My Layout", data.layouts.map((l) => l.name));
  check("...which still draws", /Tactics/.test(await draw(page, "name: Wolf\nlayout: My Layout\ntactics: Hides.\n")));

  await row("My Layout").getByLabel("Create Copy").click();
  await wait(page);
  data = (await ours(page)).statblocks;
  check("a copy has its own ID and keeps the colours", data.layouts.length === 2 && data.layouts[0].id !== data.layouts[1].id && data.layouts[1].cssProperties?.ruleColor === "#3e0f8a", data.layouts.map((l) => [l.id, l.name, l.cssProperties]));

  await row("Layout Backups").getByRole("button", { name: "Restore" }).click();
  await wait(page);
  const deleted = page.locator(".modal .setting-item").filter({ hasText: "My Layout (old)" }).first();
  await deleted.getByRole("button", { name: "Restore", exact: true }).click();
  await wait(page);
  data = (await ours(page)).statblocks;
  check("the deleted layout can be put back on its own", data.layouts.map((l) => l.name).join() === "My Layout,My Layout Copy,My Layout (old)" && new Set(data.layouts.map((l) => l.id)).size === 3, data.layouts.map((l) => l.name));

  // Delete everything, then restart: the restart must not be all that's left.
  for (const n of ["My Layout", "My Layout Copy", "My Layout (old)"]) { await row(n).getByLabel("Delete").click(); await wait(page, 100); }
  await page.evaluate(() => window.__restart());
  check("all layouts deleted and restarted: nothing left", (await ours(page)).statblocks.layouts.length === 0);
  await page.evaluate(() => { window.__tab.containerEl.remove(); const tab = (window.__tab = window.__plugin.tabs[0]); document.body.append(tab.containerEl); tab.display(); });
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  await row("Layout Backups").getByRole("button", { name: "Restore" }).click();
  await wait(page);
  const list = page.locator(".modal .setting-item-heading");
  const wanted = await page.evaluate(() => {
    const headings = [...document.querySelectorAll(".modal .setting-item-heading")];
    return headings.findIndex((h) => { let n = h.nextElementSibling, c = 0; while (n && !n.classList.contains("setting-item-heading")) { c++; n = n.nextElementSibling; } return c === 3; });
  });
  await list.nth(wanted).getByRole("button", { name: "Restore all" }).click();
  await wait(page);
  data = (await ours(page)).statblocks;
  check("...and all three come back from a backup", data.layouts.length === 3, data.layouts.map((l) => l.name));
  check("...ready to draw without a restart", /Tactics/.test(await draw(page, "name: Wolf\nlayout: My Layout\ntactics: Hides.\n")));

  await page.locator(".setting-item").filter({ has: page.locator(".setting-item-name", { hasText: /^My Layout$/ }) }).getByLabel("Edit").click();
  await wait(page, 400);
  check("the layout editor opens", (await page.locator(".modal .vertical-tab-content, .modal .vertical-tab-content-container, .modal .statblock-creator").count()) > 0 && page.errors.length === 0, page.errors.join(" | ") || (await page.evaluate(() => document.querySelector(".modal")?.innerText)));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ Creature pane and renames
async function pane() {
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) } });
  const show = (name) => page.evaluate((n) => window.__plugin.showCreature(n), name);
  const paneText = () => page.evaluate(() => window.__app.leaves[0]?.view?.statblockEl.innerText ?? "");
  const inSearch = () => page.evaluate(() => window.__inputSuggests.find((s) => s.items?.some((i) => i.name === "Saved Ogre")).items.map((i) => i.name).sort().join());
  await wait(page, 1500); // the index is rebuilt a moment after the bestiary is ready
  check("showing a creature opens the pane", (await show("wolf")) === "Wolf");
  await wait(page);
  check("...with its statblock", /Wolf/.test(await paneText()) && /13/.test(await paneText()), await paneText());
  await page.evaluate((t) => window.__app.save("Creatures/Bear.md", t), note("Bear", 12));
  await wait(page, 500);
  check("a creature added while the pane is open turns up in its search", (await inSearch()) === "Bear,Saved Ogre,Wolf", await inSearch());
  await wait(page, 1500);
  check("...and can be shown, in the same pane", (await show("Bear")) === "Bear" && (await page.evaluate(() => window.__app.leaves.length)) === 1);
  await wait(page);
  check("...", /Bear/.test(await paneText()) && !/Wolf/.test(await paneText()), await paneText());

  await page.evaluate((t) => window.__app.save("Creatures/Bear.md", t), note("Bear", 19));
  await wait(page, 600);
  check("editing the creature on show updates the pane", /19/.test(await paneText()), await paneText());
  await page.evaluate((t) => window.__app.save("Creatures/Bear.md", t), note("Owlbear", 12));
  await wait(page, 500);
  check("a renamed creature doesn't leave its old name behind", (await inSearch()) === "Owlbear,Saved Ogre,Wolf", await inSearch());
  await page.evaluate((t) => window.__app.save("Creatures/Other.md", t), note("Wolf", 15));
  await wait(page, 400);
  await page.evaluate((t) => window.__app.save("Creatures/Wolf.md", t), note("Dire Wolf", 14));
  await wait(page, 500);
  check("...but leaves another note's creature of that name alone", (await inSearch()) === "Dire Wolf,Owlbear,Saved Ogre,Wolf", await inSearch());

  const search = page.locator(".creature-view-top-pane input");
  const listed = () => page.evaluate(() => window.__inputSuggests.find((s) => s.inputEl.closest(".creature-view-top-pane")).shown.map((r) => r.item.name).join());
  await page.evaluate((t) => { // typed into an open note, not saved by Obsidian yet
    window.__app.save("Creatures/New.md", "---\nstatblock: inline\n---\n");
    const view = new window.ObsidianStub.MarkdownView(window.__app.notes.get("Creatures/New.md"), t);
    window.__app.leaves.push({ type: "markdown", view });
  }, note("Frost Imp", 13));
  await search.fill("Frost"); // focuses it first
  check("a creature typed a moment ago isn't known yet...", (await listed()) === "", await listed());
  await wait(page, 500);
  check("...but searching saves its note, and it appears in the open results without retyping", (await listed()) === "Frost Imp", await listed());
  const mtime = () => page.evaluate(() => window.__app.notes.get("Creatures/New.md").stat.mtime);
  const before = await mtime();
  await search.blur();
  await search.focus();
  await wait(page, 200);
  check("a note without changes isn't saved again", (await mtime()) === before);
  await page.evaluate(() => { window.__app.leaves = window.__app.leaves.filter((l) => l.type !== "markdown"); });
  await search.fill("");

  await page.evaluate((t) => window.__app.save("Inbox/Moved.md", t), note("Moved Imp", 13));
  await wait(page, 300);
  check("a note outside the bestiary folders isn't read", !/Moved Imp/.test(await inSearch()));
  await page.evaluate(() => {
    const app = window.__app, f = app.notes.get("Inbox/Moved.md"), to = "Creatures/Moved.md";
    app.notes.delete(f.path);
    app.text.set(to, app.text.get(f.path));
    f.path = to;
    app.notes.set(to, f);
    app.vault.trigger("rename", f, "Inbox/Moved.md");
  });
  await wait(page, 400);
  check("...until it's moved into one", /Moved Imp/.test(await inSearch()), await inSearch());

  for (let i = 0; i < 5; i++) await page.evaluate((n) => window.__app.leaves[0].view.render(window.FantasyStatblocks.getBestiary().get(n)), i % 2 ? "Wolf" : "Owlbear");
  check("redrawing the pane doesn't pile up listeners", (await page.evaluate(() => window.__app.workspace.count("fantasy-statblocks:bestiary:creature-added"))) === 1);
  await page.evaluate(() => window.__plugin.unload());
  check("unloading the plugin leaves the pane's place in the workspace", await page.evaluate(() => window.__app.leaves.length === 1));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ mobile; Fantasy Statblocks still on; new vault; damaged file
async function variants() {
  let page = await start({ mobile: true, disk: { [FS_FILE]: JSON.stringify(fsData) } });
  check("mobile: loads without Node modules or a status bar, and draws statblocks", /Armor Class\s*13/.test(await draw(page, "name: Wolf\nac: 13\n")) && page.errors.length === 0, page.errors);
  check("mobile: never asks for a Node module", (await page.evaluate(() => window.__required.filter((r) => !/^(obsidian|@codemirror|@lezer)/.test(r)).join())) === "");
  await page.close();

  page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, enabled: ["obsidian-5e-statblocks"] });
  check("while Fantasy Statblocks is enabled it keeps its job", await page.evaluate(() => !window.__plugin.processors.statblock && !window.__plugin.statblocks && window.__notices.some((n) => /disable Fantasy Statblocks and restart/.test(n))));
  await page.evaluate(() => { window.__plugin.tabs[0].display(); });
  await page.evaluate(() => { window.__notices = []; return window.__restart(); });
  check("...and the advice to switch is given once", await page.evaluate(() => !window.__notices.some((n) => /disable Fantasy Statblocks/.test(n))));
  await page.evaluate(() => window.__restart([]));
  check("...until it's disabled: then its data comes across", (await ours(page)).statblocks?.layouts.length === 2 && /Wolf/.test(await draw(page, "name: Wolf\n")));
  await page.close();

  page = await start();
  check("without Fantasy Statblocks data it starts with the built-in layouts", /Armor Class/.test(await draw(page, "name: Wolf\nac: 13\nhp: 5\nstats: [10,10,10,10,10,10]\n")) && (await backups(page)).length === 0 && page.errors.length === 0, page.errors);
  await page.close();

  page = await start({ disk: { [FS_FILE]: '{"layouts": [' } });
  check("a damaged Fantasy Statblocks file is reported, and tried again next time", await page.evaluate(() => window.__notices.some((n) => /could not be imported/.test(n))) && (await ours(page)).importedFromFantasyStatblocks === 0);
  await page.evaluate(([f, t]) => { window.__app.disk.set(f, t); return window.__restart(); }, [FS_FILE, JSON.stringify(fsData)]);
  check("...then imported", (await ours(page)).statblocks.layouts.length === 2);
  await page.close();
}

// ------------------------------------------------------------ the bundled server, in Node
async function server() {
  const { WebSocket } = await import("ws");
  const anything = new Proxy(class {}, { get: (t, k) => (k === "prototype" || k === Symbol.hasInstance ? t[k] : k === Symbol.toPrimitive ? () => "" : anything), apply: () => anything });
  const api = new Proxy({ Platform: { isDesktopApp: true }, Notice: class {}, debounce: (f) => f }, { get: (t, k) => t[k] ?? class {} });
  const obsidianRequire = (id) => (id === "obsidian" ? api : /^@(codemirror|lezer)\//.test(id) ? anything : require(id));
  Object.assign(globalThis, { window: globalThis, HTMLElement: class {}, document: {} });
  try {
    const mod = { exports: {} };
    new Function("require", "module", "exports", code)(obsidianRequire, mod, mod.exports);
    const Plugin = mod.exports.default;
    const plugin = Object.assign(Object.create(Plugin.prototype), { settings: { port: 27391 }, manifest: { version: "t" }, app: { vault: { getName: () => "V" } }, index: [], version: "v", clients: 0, statusEl: null });
    await plugin.startServer();
    const origin = "https://gizmo73.github.io";
    const reply = await new Promise((resolve, reject) => {
      const ws = new WebSocket("ws://127.0.0.1:27391/ws", { headers: { origin } });
      ws.on("open", () => ws.send(JSON.stringify({ id: 1, kind: "hello" })));
      ws.on("message", (m) => { resolve(JSON.parse(String(m))); ws.close(); });
      ws.on("error", reject);
    });
    check("desktop: the bundled server answers Owlbear", plugin.serverState === "listening" && reply.ok === true && reply.result.vault === "V", reply);
    await plugin.server.close();
  } catch (err) {
    check("desktop: the bundled server answers Owlbear", false, err.stack);
  }
}

// ------------------------------------------------------------ line breaks
async function lineBreaks() {
  const imp = note("Imp", 13).replace('"Hides."', '"Hides.\\nThen bites.\\n\\nFlees."');
  const broken = note("Broken", 1).replace('"Hides."', '"a\\nb": "c"');
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, notes: { "Creatures/Imp.md": imp, "Creatures/Broken.md": broken, "Creatures/Wolf.md": note("Wolf", 13) } });
  const text = (p) => page.evaluate((p) => window.__app.text.get(p), p);
  const tactics = () => page.evaluate(() => window.FantasyStatblocks.getBestiary().get("Imp").tactics);
  const drawn = await draw(page, 'name: Imp\nlayout: My Layout\ntactics: "Hides.\nThen bites.\n\nFlees."\n');
  check("line breaks typed in quotes show as line breaks", /Hides\.\nThen bites\.\n\s*\nFlees\./.test(drawn), drawn);
  await page.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  const open = async () => { await page.getByRole("button", { name: "Find notes" }).click(); await wait(page); return page.locator(".modal").innerText(); };
  const before = await tactics();
  const shown = await open();
  check("converting lists the notes first, and changes nothing yet", /3 \\ns? in the statblocks of 1 note/.test(shown) && /Creatures\/Imp\.md \(3\)/.test(shown) && /1 \\n will be left alone/.test(shown) && (await text("Creatures/Imp.md")) === imp, shown);
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  await wait(page, 500);
  check("...then writes real line breaks", (await text("Creatures/Imp.md")) === imp.replace("Hides.\\nThen bites.\\n\\nFlees.", "Hides.\n  Then bites.\n\n  Flees."), await text("Creatures/Imp.md"));
  check("...that the bestiary reads the same", (await tactics()) === before && before === "Hides.\nThen bites.\n\nFlees.", await tactics());
  check("...and leaves a statblock with a mistake alone", (await text("Creatures/Broken.md")) === broken);
  await open();
  await page.getByRole("button", { name: "Undo last conversion" }).click();
  await wait(page, 400);
  check("...and it can be undone", (await text("Creatures/Imp.md")) === imp && !/Undo/.test(await open()));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

await Promise.all([takeover(), settings(), pane(), variants(), lineBreaks()]);
await browser.close();
await server();
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
