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
// Obsidian provides CodeMirror; the same copy has to be used throughout.
const CM = ["@codemirror/autocomplete", "@codemirror/commands", "@codemirror/language", "@codemirror/state", "@codemirror/view", "@lezer/common", "@lezer/highlight", "@lezer/lr"];
const codemirror = (await build({ stdin: { contents: CM.map((m, i) => `import * as m${i} from "${m}";`).join("") + `window.__cm = {${CM.map((m, i) => `"${m}": m${i}`)}};`, resolveDir: root }, bundle: true, write: false, logLevel: "warning" })).outputFiles[0].text;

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
  await page.addScriptTag({ content: codemirror });
  await page.evaluate(async ({ code, disk, enabled, notes }) => {
    const anything = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : anything), apply: () => anything, construct: () => anything });
    window.__required = [];
    const require = (id) => {
      window.__required.push(id);
      if (id === "obsidian") return window.ObsidianStub;
      if (/^@(codemirror|lezer)\//.test(id)) return window.__cm[id] ?? anything;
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

  await page.evaluate(() => { window.__app.setting = { close() {} }; });
  await page.locator(".setting-item").filter({ has: page.locator(".setting-item-name", { hasText: /^Add New Layout$/ }) }).getByLabel("Add New Layout").click();
  await wait(page, 700);
  data = (await ours(page)).statblocks;
  check("a new layout opens in the editor, with a name to start from", data.layouts.length === 4 && data.layouts.at(-1).name === "New layout" && /^\s*(Saved Ogre|Wolf)/i.test(await page.locator(".layout-editor-statblock").innerText()), [data.layouts.map((l) => l.name), await page.locator(".layout-editor").innerText()]);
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

// ------------------------------------------------------------ extending creatures; importing layouts
async function inheritance() {
  const creature = (yaml) => `---\nstatblock: inline\n---\n\`\`\`statblock\n${yaml}\n\`\`\`\n`;
  const page = await start({
    disk: { [FS_FILE]: JSON.stringify({ ...fsData, useDice: false }) },
    notes: {
      "Creatures/Elder.md": creature("name: Elder\nac: 10\nhp: 1\nspeed: 10 ft.\nactions:\n  - name: Bite\n    desc: Old bite."),
      "Creatures/Parent.md": creature("name: Parent\nextends: Elder\nac: 15\nsaves:\n  - dexterity: 5"),
      "Creatures/Child.md": creature("name: Child\nextends: Parent\nhp: 99\nactions+:\n  - name: Claw\n    desc: New claw.\nsaves+:\n  - wisdom: 3"),
      "Creatures Old/Stale.md": note("Stale", 9),
    },
  });
  const get = (name) => page.evaluate((n) => window.FantasyStatblocks.getCreatureFromBestiary(n), name);
  const child = await get("Child");
  check("a creature takes from its parent before its grandparent", child.ac === 15 && child.hp === 99 && child.speed === "10 ft.", child);
  const count = (text, what) => text.split(what).length - 1;
  const source = "monster: Child\nlayout: Basic 5e Layout\n";
  const texts = [await draw(page, source), await draw(page, source)];
  check('"actions+" and "saves+" add to what is inherited, once, however often it is drawn', texts.every((t) => ["+5", "+3", "Old bite.", "New claw."].every((what) => count(t, what) === 1)), texts);
  await page.evaluate(() => window.__app.save("Creatures/Parent.md", window.__app.text.get("Creatures/Parent.md").replace("ac: 15", "ac: 17")));
  await wait(page, 500);
  const followed = await page.evaluate(() => document.querySelector("#out").innerText);
  check("a statblock that's open follows a change to the creature it extends", /17/.test(followed) && /Child/.test(followed) && /99/.test(followed) && count(followed, "New claw.") === 1, followed);
  check("a folder that only starts with the bestiary folder's name isn't in it", !(await page.evaluate(() => window.FantasyStatblocks.hasCreature("Stale"))));
  await page.close();

  const empty = await start({ notes: {}, disk: { [FS_FILE]: JSON.stringify({ ...fsData, monsters: [] }) } });
  check("an empty bestiary folder still counts as read", await empty.evaluate(() => window.FantasyStatblocks.isResolved()));
  await empty.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await empty.getByRole("button", { name: "Statblocks", exact: true }).click();
  const names = async () => (await ours(empty)).statblocks.layouts.map((l) => l.name).join();
  const importLayout = async (layout) => {
    await empty.locator(".statblock-file-upload input").setInputFiles({ name: "layout.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(layout)) });
    await wait(empty);
  };
  const scripted = { id: "imp1", name: "Scripted", blocks: [{ type: "group", id: "g", properties: [], nested: [block("x", "property", ["ac"], { callback: "return 'made by a script'" })] }] };
  const had = await names();
  await importLayout(scripted);
  await empty.locator(".modal").getByRole("button", { name: "Cancel" }).click();
  await wait(empty);
  check("a layout with a script in it isn't imported when that's refused", (await names()) === had, await names());
  await importLayout(scripted);
  await empty.locator(".modal").getByRole("button", { name: "Import", exact: true }).click();
  await wait(empty);
  check("...and is when it's allowed, ready to draw", (await names()) === `${had},Scripted` && /made by a script/.test(await draw(empty, "name: Wolf\nac: 1\nlayout: Scripted\n")), await names());
  await importLayout({ id: "imp2", name: "Plain", blocks: [block("y", "property", ["ac"])] });
  check("...one without comes straight in", (await names()) === `${had},Scripted,Plain`, await names());
  check("no errors", empty.errors.length === 0, empty.errors);
  await empty.close();
}

// ------------------------------------------------------------ saves and skills from proficiencies
async function proficiencies() {
  const stats = "stats: [16, 14, 18, 12, 13, 17]\n";
  const skillsLayout = { id: "sk", name: "Skills", blocks: [{ type: "group", id: "g", properties: ["skillsaves"], nested: [block("s1", "saves", ["saves"], { display: "Saves" }), block("s2", "saves", ["skillsaves"], { display: "Skills" })] }, block("s3", "abilities", ["stats"])] };
  const arlon = `\`\`\`statblock\nname: Arlon\ncr: 7\n${stats}saves:\n  - dexterity: 6\n  - wisdom: 4\nskillsaves:\n  - athletics: 6\n  - stealth: 8\n\`\`\`\n`;
  const page = await start({ disk: { [FS_FILE]: JSON.stringify({ ...fsData, layouts: [skillsLayout], default: "sk" }) }, notes: { "Creatures/Arlon.md": `---\nstatblock: inline\n---\n${arlon}` } });
  check("layouts that show skillsaves show skillprof now", /"skillprof"/.test(JSON.stringify((await ours(page)).statblocks.layouts)) && !/skillsaves/.test(JSON.stringify((await ours(page)).statblocks.layouts)));
  const flat = async (source) => (await draw(page, source)).replace(/\s+/g, " ");
  const at7 = await flat(`name: A\ncr: 7\n${stats}saves: [dex, con]\nskillprof: [perception, stealth x2]\n`);
  check("proficiencies are drawn as bonuses, in the list and the ability table", /Dexterity \+5 ?, ?Constitution \+7|Dexterity \+5 Constitution \+7/.test(at7) && /Perception \+4/.test(at7) && /Stealth \+8/.test(at7) && /Dex \+2 \+5/.test(at7) && /Con \+4 \+7/.test(at7) && /Wis \+1 \+1/.test(at7), at7);
  const at21 = await flat(`name: A\ncr: 21\n${stats}saves: [dex, con]\nskillprof: [perception, stealth x2]\n`);
  check("...that follow the CR", /Dex \+2 \+9/.test(at21) && /Perception \+8/.test(at21) && /Stealth \+16/.test(at21), at21);
  const ring = await flat(`name: A\ncr: 7\n${stats}saves: [dex+2, con, all+1]\n`);
  check("...with points on top, for one or all", ["Str +3 +4", "Dex +2 +8", "Con +4 +8", "Wis +1 +2"].every((s) => ring.includes(s)), ring);
  const older = await flat(`name: A\ncr: 7\n${stats}saves:\n  - dex: 9\nskillsaves:\n  - stealth: 11\n`);
  check("...and statblocks with numbers and skillsaves still work", /Dex \+2 \+9/.test(older) && /Stealth \+11/.test(older), older);

  const before = await flat("monster: Arlon\n");
  await page.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  const convert = async (name) => {
    await page.locator(".setting-item").filter({ hasText: name }).getByRole("button", { name: "Find notes" }).click();
    await wait(page);
    const shown = await page.locator(".modal").innerText();
    await page.getByRole("button", { name: "Convert", exact: true }).click();
    await wait(page, 600);
    return shown;
  };
  const shown = await convert("Convert Saves to Proficiencies");
  check("the saves converter lists the numbers that don't fit", /1 statblock in 1 note/.test(shown) && /Arlon\.md: dexterity \+6, not \+5/.test(shown), shown);
  await convert("Convert skillsaves to skillprof");
  const text = await page.evaluate(() => window.__app.text.get("Creatures/Arlon.md"));
  check("both converters write proficiencies", text.includes("saves:\n  - dexterity: 6\n  - wis\nskillprof: [athletics, stealth x2]\n```"), text);
  check("...that look the same", (await flat("monster: Arlon\n")) === before && /Stealth \+8/.test(before), [before, await flat("monster: Arlon\n")]);
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ the button that puts a note in the bestiary
async function button() {
  const npc = (own) => `---\ntags:\n  - NPC\n${own}---\n\`\`\`statblock-button\n\`\`\`\n\n\`\`\`statblock\nname: Iarno\ncr: 5\n\`\`\`\n`;
  const plain = (own) => `---\n${own}---\n\`\`\`statblock-button\n\`\`\`\n\n\`\`\`\nname: ${/no/.test(own) ? "Sildar" : "Gundren"}\ncr: 1\ntraits:\n#  - name:\n\`\`\`\nEnd.\n`;
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, notes: { "Creatures/NPCs/Iarno.md": npc("statblock: no\n"), "Creatures/NPCs/Halia.md": "Only text.\n", "Creatures/NPCs/Sildar.md": plain("statblock: no\n"), "Creatures/NPCs/Gundren.md": plain("statblock: inline\n") } });
  const show = async (path, source = "") => {
    await page.evaluate(([path, source]) => {
      document.querySelector("#out")?.remove();
      const el = document.body.createDiv({ attr: { id: "out" } });
      window.__plugin.processors["statblock-button"](source, el, { sourcePath: path, addChild: (c) => window.__plugin.addChild(c) });
    }, [path, source]);
    await wait(page, 100);
    return page.locator("#out button");
  };
  const state = () => page.locator("#out").innerText().then((s) => s.replace(/\s+/g, " ").trim());
  const names = () => page.evaluate(() => window.FantasyStatblocks.getBestiaryNames());
  check('an NPC with "statblock: no" isn\'t in the bestiary', !(await names()).includes("Iarno"));
  let b = await show("Creatures/NPCs/Iarno.md");
  check("...and says so, with a button", (await state()) === "Excluding statblock Use statblock", await state());
  await b.click();
  await wait(page, 800);
  const text = (path) => page.evaluate((p) => window.__app.text.get(p), path);
  check("pressing it sets the property and nothing else", (await text("Creatures/NPCs/Iarno.md")).includes("statblock: inline") && /- NPC\n/.test(await text("Creatures/NPCs/Iarno.md")) && (await text("Creatures/NPCs/Iarno.md")).endsWith(npc("").split("---\n")[2]), await text("Creatures/NPCs/Iarno.md"));
  check("...puts it in the bestiary and offers to exclude it", (await names()).includes("Iarno") && (await state()) === "Using custom statblock Exclude", [await names(), await state()]);
  const used = await text("Creatures/NPCs/Iarno.md");
  await b.click();
  await wait(page, 800);
  check("excluding it only changes the property back", (await text("Creatures/NPCs/Iarno.md")).replace(/statblock: '?no'?\n/, "statblock: inline\n") === used && !(await names()).includes("Iarno") && (await state()) === "Excluding statblock Use statblock", [await text("Creatures/NPCs/Iarno.md"), await state()]);
  await b.click();
  await wait(page, 800);
  check("...and it can be used again", (await text("Creatures/NPCs/Iarno.md")) === used && (await names()).includes("Iarno"));
  await page.evaluate((t) => window.__app.save("Creatures/NPCs/Iarno.md", t), npc("statblock: no\n"));
  await wait(page, 800);
  check('...and back to "no" takes it out again', !(await names()).includes("Iarno") && /^Excluding/.test(await state()), await names());
  for (const [name, was] of [["Sildar", "statblock: no\n"], ["Gundren", "statblock: inline\n"]]) {
    b = await show(`Creatures/NPCs/${name}.md`);
    check("...a plain block isn't in use yet", (await state()) === (/no/.test(was) ? "Excluding statblock Use statblock" : "Statblock not started Use statblock"), await state());
    await b.click();
    await wait(page, 800);
    const now = await text(`Creatures/NPCs/${name}.md`);
    check(`one press also makes the plain block a statblock (${was.trim()})`, now === plain(was).replace(was, "statblock: inline\n").replace("```\nname", "```statblock\nname") && (await names()).includes(name) && /^Using/.test(await state()), [now, await names()]);
  }
  b = await show("Creatures/NPCs/Halia.md", "Make a statblock\n");
  check("the button takes its label from the block", (await b.innerText()) === "Make a statblock");
  await b.click();
  await wait(page);
  const notices = await page.evaluate(() => window.__notices.join("|"));
  check("...adds the property if there is none, and says a statblock is missing", (await text("Creatures/NPCs/Halia.md")) === "---\nstatblock: inline\n---\nOnly text.\n" && /Halia will be in the bestiary once/.test(notices), [await text("Creatures/NPCs/Halia.md"), notices]);
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ environments from the frontmatter
async function environments() {
  const creature = (name, own = "") => `---\nstatblock: inline\nenvironment:\n  - "[[Places/Forest|Forest]]"\n  - Hills\n---\n# Note\n\`\`\`statblock\nname: ${name}\ntype: beast\n${own}\`\`\`\nAfter.\n`;
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, notes: { "Creatures/Wolf.md": creature("Wolf"), "Creatures/Bat.md": creature("Bat", "environment: Cave\n") } });
  const text = (name) => page.evaluate((n) => window.__app.text.get(`Creatures/${n}.md`), name);
  await page.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  const open = async () => {
    await page.locator(".setting-item").filter({ hasText: "Copy Environments Into Statblocks" }).getByRole("button", { name: "Find notes" }).click();
    await wait(page);
    return page.locator(".modal").innerText();
  };
  const shown = await open();
  check("copying environments lists only the notes that need it", /1 statblock in 1 note/.test(shown) && /Wolf\.md/.test(shown) && !/Bat\.md/.test(shown), shown);
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  await wait(page, 600);
  check("...then adds them to the statblock and nothing else", (await text("Wolf")) === creature("Wolf", 'environment:\n  - "[[Places/Forest|Forest]]"\n  - Hills\n') && (await text("Bat")) === creature("Bat", "environment: Cave\n"), await text("Wolf"));
  const cell = await page.evaluate(() => {
    const view = window.__bases["owlbear-bestiary"].factory({ config: { get: () => undefined, set() {}, getOrder: () => [] } }, document.body);
    view.data = { data: [...window.__app.notes.values()].map((file) => ({ file })) };
    view.onDataUpdated();
    return document.querySelector(".bestiary-view").innerText;
  });
  check("...where the Bestiary view reads them, links by name", /Bat[^\n]*Cave/.test(cell.replace(/\n*\t\n*/g, " ")) && /Wolf[^\n]*Forest, Hills/.test(cell.replace(/\n*\t\n*/g, " ")), cell);
  await open();
  await page.getByRole("button", { name: "Undo last conversion" }).click();
  await wait(page, 400);
  check("...and it can be undone", (await text("Wolf")) === creature("Wolf"));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ the encounter builder
async function builder() {
  const creature = (name, cr, role, type, more = "") => `---\nstatblock: inline\nenvironment: Hills\n---\n\`\`\`statblock\nname: ${name}\ncr: ${cr}\ncr_role: ${role}\ntype: ${type}\n${more}\`\`\`\n`;
  const session = '# Fight\n\n> [!danger] Now\n> ```encounter\n> name: Bridge\n> creatures:\n>   - 1: Rot Troll, 50 # wounded\n> ```\n';
  const notes = {
    "Statblocks/Rot Troll.md": creature("Rot Troll", 3, "Skirmisher", "Giant", "environment: Swamp\n"), "Statblocks/Cave Troll.md": creature("Cave Troll", 4, "Brute", "Giant"),
    "Statblocks/Troll Hexer.md": creature("Troll Hexer", 2, "Controller", "Giant"), "Statblocks/Troll Bo.md": creature("Troll Bo", 2, "Brute", "Giant"),
    "Troll Ma.md": creature("Troll Ma", 2, "Brute", "Giant").replace("---\n", "---\ntags:\n  - NPC\n"), "Session.md": session,
  };
  const fresh = JSON.stringify({ parties: [{ name: "LiS", members: ["A", "B", "C", "D"], level: 3 }], budgets: "3 1 2 3 6\nminions 0 5\nsolo 7 1 2 3", statblocks: { ...fsData, monsters: [], paths: ["/"] }, importedFromFantasyStatblocks: 1, importedFromInitiativeTracker: 1 });
  const page = await start({ mobile: true, disk: { [OUR_FILE]: fresh }, notes });
  await page.setViewportSize({ width: 390, height: 800 });
  const text = (path = "Session.md") => page.evaluate((p) => window.__app.text.get(p), path);
  const draw = (source) => page.evaluate((source) => {
    document.querySelector(".test-block")?.remove();
    const el = document.body.createDiv({ cls: "test-block" });
    window.__plugin.processors.encounter(source, el, { sourcePath: "Session.md", getSectionInfo: () => ({ text: window.__app.text.get("Session.md"), lineStart: 2, lineEnd: 7 }), addChild: (c) => window.__plugin.addChild(c) });
  }, source);
  await draw("name: Bridge\ncreatures:\n  - 1: Rot Troll, 50 # wounded\n");
  const modal = page.locator(".obb-builder");
  await page.locator(".test-block").getByRole("button", { name: "Edit" }).click();
  check("Edit on a block opens the builder with what's in it", /Rot Troll/.test(await modal.innerText()) && /HP 50/.test(await modal.innerText()) && /CR 3/.test(await modal.locator(".obb-difficulty").innerText()), await modal.innerText());
  await modal.getByPlaceholder("Search your bestiary").fill("troll");
  check("the search has every creature, NPCs too, and only what's in statblocks counts as environment", (await modal.locator(".obb-builder-choice").count()) === 5 && (await modal.getByLabel("Environment").locator("option").allInnerTexts()).join() === "Any environment,Swamp" && /Troll Ma[^]*NPC/.test(await modal.locator(".obb-builder-found").innerText()), await modal.locator(".obb-builder-found").innerText());
  await modal.locator(".obb-builder-choice", { hasText: "Troll Hexer" }).click();
  await modal.locator(".obb-builder-choice", { hasText: "Troll Hexer" }).click();
  check("a tap adds one, and the difficulty follows", /CR 7/.test(await modal.locator(".obb-difficulty").innerText()) && (await text()) === session, await modal.innerText());
  await modal.getByRole("button", { name: "One Troll Hexer fewer" }).click();
  await modal.getByLabel("B", { exact: true }).uncheck();
  check("fewer players make it harder", /Hard 9/.test(await modal.locator(".obb-difficulty").innerText()), await modal.innerText());
  await modal.getByRole("button", { name: "Save" }).click();
  await wait(page, 200);
  check("Save writes the block and leaves the rest of the note alone", (await text()) === session.replace("> creatures:", "> absent: [B]\n> creatures:").replace("# wounded\n", "# wounded\n>   - 1: Troll Hexer\n") && (await modal.count()) === 0, await text());

  await draw("name: Bridge\nabsent: [B]\ncreatures:\n  - 1: Rot Troll, 50 # wounded\n  - 1: Troll Hexer\n");
  check("the block shows how many are there", /3 of 4\s*players[^]*Without B/.test(await page.locator(".test-block").innerText()), await page.locator(".test-block").innerText());
  await page.locator(".test-block").getByRole("button", { name: "Edit" }).click();
  await modal.getByRole("button", { name: "Suggest" }).click();
  const offered = await modal.locator(".obb-builder-options").innerText();
  check("Suggest fills the rest with the same kind, never an NPC", /In common: troll/.test(offered) && !/Troll Ma/.test(offered), offered);
  const before = await text();
  await modal.getByRole("button", { name: "Insert below" }).first().click();
  await wait(page, 200);
  const after = await text();
  check("Insert below puts an option under the block, in the same callout", after.startsWith(before) && /> ```encounter\n> name: Bridge \(2\)\n> absent: \[B\]\n> creatures:\n>   - 1: Rot Troll, 50/.test(after.slice(before.length)), after);
  await modal.getByRole("button", { name: "Use this" }).first().click();
  check("Use this adds an option to the encounter", /Hard/.test(await modal.locator(".obb-rating").innerText()) && (await modal.locator(".obb-builder-option").count()) === 0, await modal.innerText());
  check("it fits on a phone", await page.evaluate(() => document.querySelector(".obb-builder").scrollWidth <= 390));
  await page.evaluate(() => window.__app.save("Session.md", "Something else"));
  await modal.getByRole("button", { name: "Save" }).click();
  await wait(page, 200);
  check("a block that changed in the meantime isn't overwritten", (await text()) === "Something else" && /changed in the meantime/.test((await page.evaluate(() => window.__notices)).at(-1)) && (await modal.count()) === 1);
  await modal.getByRole("button", { name: "Cancel" }).click();

  // A name, which Owlbear's list follows.
  const named = "# Fight\n\n```encounter\ncreatures:\n  - 1: Rot Troll\n```\n";
  await page.evaluate((t) => window.__app.save("Session.md", t), named);
  await draw("creatures:\n  - 1: Rot Troll");
  await page.locator(".test-block").getByRole("button", { name: "Send to Owlbear" }).click();
  await page.locator(".test-block").getByRole("button", { name: "Edit" }).click();
  await modal.getByLabel("Name", { exact: true }).fill("Bridge");
  await modal.getByRole("button", { name: "One Rot Troll more" }).click();
  await modal.getByRole("button", { name: "Save" }).click();
  await wait(page, 200);
  check("the builder names an encounter", (await text()) === named.replace("creatures:\n  - 1", "name: Bridge\ncreatures:\n  - 2"), await text());
  check("...also in Owlbear's list", (await ours(page)).encounters.map((e) => [e.id, e.name].join()).join() === "block:Session.md::Bridge,Bridge", (await ours(page)).encounters);

  // New encounter, and Cancel.
  const fresh2 = (body, line) => page.evaluate(([body, line]) => {
    window.__app.save("Session.md", body);
    let lines = body.split("\n");
    const put = () => window.__app.save("Session.md", lines.join("\n"));
    const editor = {
      getCursor: () => ({ line, ch: 0 }), getLine: (n) => lines[n], lineCount: () => lines.length, getValue: () => lines.join("\n"),
      replaceRange: (t, a, z = a) => { const at = (p) => lines.slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.ch; const all = lines.join("\n"); lines = (all.slice(0, at(a)) + t + all.slice(at(z))).split("\n"); put(); },
    };
    const command = window.__plugin.commands.find((c) => c.id === "new-encounter");
    return command.editorCheckCallback(false, editor, { file: { path: "Session.md" } });
  }, [body, line]);
  for (const [body, line] of [["A\n\nB\n", 1], ["A\nB", 0], ["A\nB", 1], ["", 0]]) {
    await fresh2(body, line);
    const there = await text();
    await modal.getByRole("button", { name: "Cancel" }).click();
    await wait(page, 100);
    check(`Cancel takes the new block out again (${JSON.stringify(body)}, line ${line})`, there.includes("```encounter\ncreatures:\n```") && (await text()) === body, [there, await text()]);
  }
  await fresh2("A\n\nB\n", 1);
  check("a new encounter says so", /^New encounter/.test((await page.locator(".modal").innerText()).trim()) && (await modal.getByLabel("Allies").getAttribute("placeholder")) === "Allies, e.g. hobgoblin");
  await modal.getByPlaceholder("Search your bestiary").fill("cave");
  await modal.locator(".obb-builder-choice").first().click();
  await modal.getByLabel("Name", { exact: true }).fill("Cave");
  await modal.getByRole("button", { name: "Save" }).click();
  await wait(page, 200);
  check("...and Save keeps it", (await text()) === "A\n```encounter\nname: Cave\ncreatures:\n  - 1: Cave Troll\n```\n\nB\n", await text());

  await page.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await page.locator(".setting-item").filter({ hasText: "Named characters without the tag" }).getByRole("button").click();
  await page.getByLabel("Names", { exact: true }).fill("Troll Bo\nNobody");
  await page.getByRole("button", { name: "Find notes" }).click();
  await wait(page);
  check("marking named characters shows the notes first", /1 statblock in 1 note/.test(await page.locator(".modal").innerText()), await page.locator(".modal").innerText());
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  await wait(page, 600);
  check("...then adds npc: true, which the builder goes by", /name: Troll Bo\nnpc: true\ncr/.test(await text("Statblocks/Troll Bo.md")) && (await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 2000)); return window.__plugin.candidate("Troll Bo").npc; })), await text("Statblocks/Troll Bo.md"));
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ the command that adds a statblock
async function inserting() {
  const note = (name) => `---\nstatblock: inline\n---\n\`\`\`statblock\nname: ${JSON.stringify(name)}\ncr: 2\nac: 13\n\`\`\`\n`;
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, notes: { "Creatures/Bog Ogre.md": note("Bog Ogre"), "Creatures/M.md": note("Mord, the Burner"), "New Thing.md": "Hi\n", "Ready.md": "---\nstatblock: inline\n---\n" } });
  const run = (body, line, path = "New Thing.md") => page.evaluate(([body, line, path]) => {
    let lines = body.split("\n");
    window.__cursor = null;
    const editor = {
      getCursor: () => ({ line, ch: 0 }), getLine: (n) => lines[n], lineCount: () => lines.length, setCursor: (c) => (window.__cursor = c), focus: () => {},
      replaceRange: (t, a, z = a) => { const at = (p) => lines.slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.ch; const all = lines.join("\n"); lines = (all.slice(0, at(a)) + t + all.slice(at(z))).split("\n"); },
    };
    window.__now = () => lines.join("\n");
    const { editorCheckCallback: call } = window.__plugin.commands.find((c) => c.id === "insert-statblock");
    const file = window.__app.notes.get(path);
    if (!call(true, editor, { file })) return false;
    call(false, editor, { file });
    return true;
  }, [body, line, path]);
  const pick = async (name) => { await page.locator(".modal").getByText(name, { exact: true }).click({ timeout: 3000 }); return page.evaluate(() => window.__now()); };
  await run("A\n\nB", 1);
  check("the list starts with a blank one", /^Blank statblock/.test((await page.locator(".suggestion-item").allInnerTexts())[0]));
  const shown = await pick("Bog Ogre");
  check("a creature is added at the cursor", shown === "A\n```statblock\ncreature: Bog Ogre\n```\nB", shown);
  check("...and drawn", /Bog Ogre[^]*13/.test(await draw(page, shown.split("\n").slice(2, -2).join("\n"))));
  await run("> Some text", 0);
  const quoted = await pick("Mord, the Burner");
  check("in a callout it stays in there, also with a comma in its name", quoted === '> Some text\n> ```statblock\n> creature: "Mord, the Burner"\n> ```', quoted);
  check("...and is drawn too", /Mord, the Burner[^]*13/.test(await draw(page, 'creature: "Mord, the Burner"')));
  await run("", 0);
  const blank = await pick("Blank statblock, to fill in");
  const [at, notice] = await page.evaluate(() => [window.__now().split("\n")[window.__cursor.line] + "|" + window.__cursor.ch, window.__notices.at(-1)]);
  check("a blank one has the note's name, and the cursor where typing starts", blank.startsWith("```statblock\nname: New Thing\nsize: Medium\ntype: \n") && blank.endsWith("\nactions:\n```") && at === "type: |6", [blank, at]);
  check("...and says what it takes to be in the bestiary", /statblock: inline/.test(notice), notice);
  const drawn = await draw(page, blank.split("\n").slice(1, -1).join("\n"));
  check("...and is drawn without errors", /New Thing/.test(drawn) && !/error|undefined|NaN|null/i.test(drawn), drawn);
  const before = await page.evaluate(() => window.__notices.length);
  await run("---\nstatblock: inline\n---\n", 3, "Ready.md");
  await pick("Blank statblock, to fill in");
  check("...only if it isn't already", (await page.evaluate(() => window.__notices.length)) === before);
  check("not inside another code block", [await run("```js\nx\n```", 1), await run("```js\nx\n```", 2)].join() === "false,false");
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ parties in the settings
async function parties() {
  const pc = (cls, more = "") => `---\ntags:\n  - Character\nclass: ${cls}\n${more}---\nHi\n`;
  const notes = { "PCs/Berald Barclay.md": pc("Bard 9"), "PCs/Valco Stone.md": pc("Rogue 4/Paladin 5"), "Old/Valco Stone.md": pc("Rogue 3"), "PCs/Dogg.md": pc("Druid"), "Rules/Untagged.md": "---\nclass: Bard 3\n---\n", "Old/Naugor Iron.md": "---\ntags:\n  - Character\n---\nOld\n", "Troll.md": "---\nstatblock: inline\n---\n```statblock\nname: Troll\ncr: 5\n```\n" };
  const saved = JSON.stringify({ parties: [{ name: "LiS", members: ["Berald"], level: 4 }], players: [{ name: "Berald" }, { name: "Tpyo" }], encounterParty: "LiS", encounters: [{ id: "x", name: "X", party: "LiS", creatures: [], addedAt: 1 }], budgets: "8 1 2 3 9\n9 1 2 4 9\n10 1 2 5 9\n20 1 2 6 9", statblocks: { ...fsData, monsters: [], paths: ["/"] }, importedFromFantasyStatblocks: 1, importedFromInitiativeTracker: 1 });
  const page = await start({ mobile: true, disk: { [OUR_FILE]: saved }, notes });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => {
    window.__pushed = []; window.__plugin.push = (p) => window.__pushed.push(p.push);
    const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display();
    const el = document.body.createDiv({ cls: "test-block" });
    window.__plugin.processors.encounter("creatures:\n  - Troll", el, { sourcePath: "A.md", getSectionInfo: () => null, addChild: (c) => window.__plugin.addChild(c) });
  });
  const row = (name) => page.locator(".obb-party-member").filter({ has: page.locator(".setting-item-name", { hasText: new RegExp(`^${name}$`) }) });
  const label = (name) => page.getByLabel(name, { exact: true });
  const block = async () => (await page.locator(".test-block").innerText()).replace(/\s+/g, " ");
  const data = async () => { await wait(page, 60); return ours(page); };
  check("a character's level comes from their note", /Bard 9, from PCs\/Berald Barclay/.test(await row("Berald").innerText()) && (await label("Level of Berald").getAttribute("placeholder")) === "9" && /1 players?, level 9/.test(await block()), [await row("Berald").innerText(), await block()]);
  await label("Add a character to LiS").fill("Valco, Dogg");
  await label("Add a character to LiS").press("Enter");
  await wait(page, 60);
  check("characters are added, and Owlbear is told", (await data()).parties[0].members.join() === "Berald,Valco,Dogg" && (await page.evaluate(() => window.__pushed)).includes("partiesChanged"), await data());
  check("two notes with the name ask which", /Several notes/.test(await row("Valco").innerText()));
  await label("Choose the note of Valco").click();
  await page.locator(".suggestion-item", { hasText: "PCs/Valco Stone (Rogue 4/Paladin 5)" }).click();
  await wait(page, 60);
  check("...and the one chosen counts", /from PCs\/Valco/.test(await row("Valco").innerText()) && (await data()).players.find((p) => p.name === "Valco").note === "PCs/Valco Stone.md");
  check("without a level, the party's is used", /level 7 \(4 to 9\) · Level of Dogg/.test(await block()) && /Level of the others/.test(await page.locator(".test-block ~ *, body").first().innerText()), await block());
  await label("Level of Dogg").and(page.locator(".setting-item input")).fill("12");
  await label("Level of Dogg").and(page.locator(".setting-item input")).blur();
  await wait(page, 60);
  await label("Choose the note of Dogg").click();
  const listed = await page.locator(".suggestion-item").allInnerTexts();
  check("the list has everything tagged Character and nothing else, whatever its folder", listed.includes("Old/Naugor Iron (no class)") && !listed.some((t) => /Troll|Untagged/.test(t)), listed);
  await page.locator(".suggestion-item", { hasText: "Naugor" }).click();
  await wait(page, 60);
  check("...and one without a level keeps the level typed", /Old\/Naugor Iron has no class with a level.*typed here/.test(await row("Dogg").innerText()) && (await data()).players.find((p) => p.name === "Dogg").level === 12, await row("Dogg").innerText());
  await page.evaluate(() => window.__plugin.changePlayer("Dogg", { note: undefined }));
  await page.evaluate(() => window.__plugin.tabs[0].display());
  check("a typed level counts, and the average is rounded", /3 players, level 10 \(9 to 12\)/.test(await block()) && /PCs\/Dogg has no class with a level.*typed here/.test(await row("Dogg").innerText()), await block());
  await page.evaluate(() => window.__app.save("PCs/Berald Barclay.md", "---\ntags: Character\nclass: Bard 10/Cleric 6\n---\nHi\n"));
  await wait(page, 700);
  check("levelling up in the note changes encounters", /level 12 \(9 to 16\)/.test(await block()), await block());
  await page.evaluate(() => { const a = window.__app; const f = a.notes.get("PCs/Valco Stone.md"); a.vault.trigger("rename", Object.assign(f, { path: "PCs/V.md" }), "PCs/Valco Stone.md"); });
  check("a chosen note is followed when it's renamed", (await data()).players.find((p) => p.name === "Valco").note === "PCs/V.md");
  await label("Name of LiS").fill("Shadow");
  await label("Name of LiS").blur();
  const renamed = await data();
  check("a party is renamed everywhere, keeping its members", renamed.parties[0].name === "Shadow" && renamed.parties[0].members.length === 3 && renamed.encounterParty === "Shadow" && renamed.encounters[0].party === "Shadow", renamed);
  await label("Name of the new party").fill("Shadow");
  await label("Name of the new party").press("Enter");
  check("two parties can't have one name", (await data()).parties.length === 1 && /already/.test((await page.evaluate(() => window.__notices)).at(-1)));
  await label("Name of the new party").fill("CoS");
  await label("Name of the new party").press("Enter");
  await wait(page, 60);
  await label("Take Dogg out of Shadow").click();
  await wait(page, 60);
  await label("Add a character to CoS").fill("Dogg");
  await label("Add a character to CoS").press("Enter");
  await wait(page, 60);
  check("a character keeps their level in another party", (await label("Level of Dogg").and(page.locator(".setting-item input")).inputValue()) === "12");
  await page.evaluate(() => window.__plugin.saveParty("Shadow", ["Berald", "New"]));
  check("Owlbear can still change a party, and levels stay", (await data()).players.find((p) => p.name === "Dogg").level === 12 && (await data()).parties[0].members.join() === "Berald,New");
  await label("Delete Tpyo").click();
  check("names in no party can be deleted", !(await data()).players.some((p) => p.name === "Tpyo"));
  await label("Delete CoS").click();
  check("deleting a party asks first", (await data()).parties.length === 2);
  await label("Delete CoS").click();
  check("...then does it, but keeps the characters", (await data()).parties.length === 1 && (await data()).players.some((p) => p.name === "Dogg"));
  check("no errors", page.errors.length === 0, page.errors);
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
  const open = async () => { await page.locator(".setting-item").filter({ hasText: "to Line Breaks" }).getByRole("button", { name: "Find notes" }).click(); await wait(page); return page.locator(".modal").innerText(); };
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

/** What goes wrong when the command palette asks each command whether it's available. */
const palette = (page) => page.evaluate(() => {
  const wrong = [];
  const editorOf = (text, line) => { const lines = text.split("\n"); return { getCursor: () => ({ line, ch: 0 }), getLine: (i) => lines[i], lineCount: () => lines.length, getValue: () => text }; };
  const editors = [editorOf("", 0), editorOf("text", 0), editorOf("```encounter", 0), editorOf("```encounter\n- 2: Wolf\n```", 1)];
  for (const c of window.__plugin.commands) {
    if (typeof c.name !== "string" || typeof c.id !== "string") wrong.push([c.id, "no name"]);
    try {
      c.checkCallback?.(true);
      if (c.editorCheckCallback) for (const e of editors) for (const ctx of [{ file: null }, { file: { path: "A.md" } }]) c.editorCheckCallback(true, e, ctx);
    } catch (err) { wrong.push([c.id, err.message]); }
  }
  return wrong;
});

// ------------------------------------------------------------ the layout editor
async function editor() {
  const layout = { id: "ed1", name: "Mine", cssProperties: { primaryColor: "#123456" }, blocks: [
    block("e1", "heading", ["name"], { size: 1 }),
    { type: "group", id: "e2", properties: [], heading: "Defences", nested: [
      { type: "inline", id: "e3", properties: [], nested: [block("e4", "property", ["ac"], { display: "Armor" }), block("e5", "property", ["hp"], { display: "Health", conditioned: true })] },
      block("e6", "property", ["damage_immunities"], { display: "Immune", conditioned: true }),
    ] },
    block("e7", "traits", ["actions"], { heading: "Actions" }),
    { type: "ifelse", id: "e8", conditions: [{ condition: "return monster.level > 20", nested: [{ type: "group", id: "e9", properties: [], nested: [block("e10", "text", [], { text: "Mighty [[Link]]" })] }] }] },
    block("e11", "image", ["image"]),
  ] };
  const page = await start({ disk: { [FS_FILE]: JSON.stringify({ ...fsData, layouts: [layout, { ...layout, id: "ed0", name: "Other" }], default: "ed1" }) }, notes: { "Creatures/Wolf.md": note("Wolf", 13), "Creatures/Bat.md": "---\nstatblock: inline\n---\n```statblock\nname: Bat\n```\n" } });
  await page.addStyleTag({ content: ".layout-editor { height: 640px; } :root { --size-4-8: 32px; --size-4-12: 48px; --interactive-accent: #7b6cd9; --text-on-accent: white; }" });
  await draw(page, "name: Wolf\nac: 13\n"); // a note that's open meanwhile
  const openEditor = () => page.evaluate(async () => { window.__app.setting = { close() {}, open() {}, openTabById(id) { window.__tab = id; const t = window.__plugin.tabs[0]; document.body.append(t.containerEl); t.display(); } }; window.__plugin.editLayout("ed1"); });
  await openEditor();
  await wait(page, 700);
  const stage = page.locator(".layout-editor-statblock:not(.is-loading)");
  const at = (id) => stage.locator(`[data-block="${id}"]`);
  const order = () => page.evaluate(() => {
    const walk = (el) => [...el.querySelectorAll("[data-block]")].filter((b) => b.parentElement.closest("[data-block]") === (el.dataset?.block ? el : null)).map((b) => { const inner = walk(b); return (b.dataset.block.startsWith("e") && b.dataset.block.length < 4 ? b.dataset.block : "new") + (inner ? `(${inner})` : ""); }).join(" ");
    return walk(document.querySelector(".layout-editor-statblock:not(.is-loading)"));
  });
  const start0 = "e1 e2(e3(e4 e5) e6) e7 e8(e9(e10)) e11";
  const settle = () => wait(page, 350);
  /** From scratch, so there's nothing to undo. */
  const openEditorAgain = async () => { await page.evaluate(async () => { const leaf = window.__app.leaves.at(-1); await leaf.view.onClose(); leaf.view.unload(); leaf.view.containerEl.remove(); leaf.detach(); }); await openEditor(); await wait(page, 700); };
  const click = async (id, options) => { await at(id).click(options); };
  const trail = () => page.locator(".layout-editor-trail").innerText().then((t) => t.replace(/\s+/g, " ").trim());

  check("the editor shows the layout with the fullest creature", (await order()) === start0 && /Wolf/.test(await stage.innerText()) && /^Wolf$/.test((await page.getByLabel("Show another creature").innerText()).trim()), await order());
  check("...what the creature lacks as faint samples, conditions as well", (await at("e6").getAttribute("class")).includes("is-sample") && /poison/.test(await at("e6").innerText()) && !(await at("e4").getAttribute("class")).includes("is-sample") && /Only if: monster.level > 20/.test(await at("e8").innerText()), await stage.innerText());
  check("...and a name for what can't be drawn", /Image \(nothing to show\)/.test(await at("e11").innerText()));
  await page.getByLabel("Show all fields").click();
  await settle();
  check("samples can be switched off", !(await at("e6").isVisible()) && (await at("e4").isVisible()));
  await page.getByLabel("Show all fields").click();
  await settle();

  await click("e4");
  const panelTab = (n) => page.locator(".layout-editor-tabs button").nth(n).click();
  check("a click picks an element, and says where it is", (await trail()) === "Statblock › Defences › Row › Armor" && (await page.locator(".is-selected").getAttribute("data-block")) === "e4", await trail());
  if (process.env.SHOT) await page.locator(".layout-editor").screenshot({ path: process.env.SHOT });
  await page.locator(".layout-editor-crumb", { hasText: "Defences" }).click();
  check("...and the trail picks the group around it", (await page.locator(".is-selected").getAttribute("data-block")) === "e2");
  await click("e10");
  check("links in it do nothing here", (await page.evaluate(() => window.__opened)) === undefined && (await trail()) === "Statblock › Only if › Group › Mighty [[Link]]", await trail());

  check("the command palette can list our commands with the editor open", (await palette(page)).length === 0, await palette(page));

  await page.getByLabel("Back to the layout settings").click();
  await wait(page, 300);
  check("a button leads back to the list of layouts", (await page.evaluate(() => window.__tab)) === "owlbear-bestiary-bridge" && /Mine/.test(await page.locator(".statblock-settings-layouts").innerText()));
  await page.evaluate(() => window.__plugin.tabs[0].containerEl.remove());

  // Another creature
  const pickList = async () => { await page.getByLabel("Show another creature").click(); return page.locator(".suggestion-item").allInnerTexts(); };
  const listed = await pickList();
  await page.locator(".suggestion-item", { hasText: "Saved Ogre" }).click();
  await settle();
  check("another creature can be picked", listed.sort().join() === "Bat,Saved Ogre,Wolf" && /Ogre/i.test(await stage.innerText()) && /59/.test(await at("e5").innerText()) && !/Wolf/.test(await stage.innerText()), [listed, await stage.innerText()]);
  await page.evaluate((md) => window.__app.save("Creatures/Late.md", md), note("Latecomer", 17));
  await wait(page, 900);
  await pickList();
  await page.locator(".prompt-input").fill("late");
  await page.locator(".suggestion-item").click();
  await settle();
  check("...one added since as well", /Latecomer/.test(await stage.innerText()) && /17/.test(await at("e4").innerText()), await stage.innerText());
  await page.evaluate((md) => window.__app.save("Creatures/Late.md", md), note("Latecomer", 18));
  await wait(page, 1300);
  check("...and it follows its note", /18/.test(await at("e4").innerText()), await at("e4").innerText());

  // The ⋮ menu
  const menu = () => page.evaluate(() => {
    const items = [];
    const make = () => { const i = { setTitle: (t) => ((i.title = t), i), setIcon: () => i, setDisabled: (d) => ((i.off = d), i), onClick: (f) => ((i.click = f), i) }; return i; };
    const m = { addItem: (f) => { const i = make(); f(i); items.push(i); return m; }, addSeparator: () => m };
    window.__app.leaves.at(-1).view.onPaneMenu(m, "more-options");
    window.__menu = items;
    return items.filter((i) => !i.off).map((i) => i.title);
  });
  check("the menu has something in it", (await menu()).join() === 'Show another creature,Edit "Other"', await menu());

  // Colours, fonts and spacing
  await panelTab(0);
  const styled = (sel, prop) => stage.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
  const styleRow = (key) => page.locator(`.layout-editor-style-row[data-key="${key}"]`);
  const setTo = (key, value) => styleRow(key).locator('input:not([type="range"])').evaluate((el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, value);
  const cssNow = async () => (await ours(page)).statblocks.layouts.find((l) => l.id === "ed1").cssProperties;
  await click("e1");
  check("clicking the title opens its colours", (await page.locator(".layout-editor-style[open]").evaluateAll((els) => els.map((e) => e.dataset.group))).join() === "Main,Title");
  check("...which follow the main colour until changed", (await styleRow("headingFontColor").innerText()).includes("Same as Text colour") && (await styleRow("headingFontColor").locator("input").inputValue()) === "#123456" && (await styleRow("headingFontColor").getByLabel("Reset").isDisabled()));
  const drawnBefore = await stage.elementHandle();
  await setTo("headingFontColor", "#ff0000");
  await setTo("headingFontColor", "#00ff00");
  check("a new colour shows at once, without drawing again", (await styled(".heading", "color")) === "rgb(0, 255, 0)" && (await drawnBefore.evaluate((e) => e.isConnected)) && /Not saved/.test(await page.locator(".layout-editor-bar").innerText()), await styled(".heading", "color"));
  await setTo("primaryColor", "#0000ff");
  check("...and the main one takes along what follows it", (await styled(".section-header", "color")) === "rgb(0, 0, 255)" && (await styled(".heading", "color")) === "rgb(0, 255, 0)");
  await setTo("headingFontSize", "40");
  check("sizes get px", (await styled(".heading", "fontSize")) === "40px");
  await setTo("headingFont", "Avenir Next LT Pro");
  check("fonts too", (await styled(".heading", "fontFamily")) === '"Avenir Next LT Pro"', await styled(".heading", "fontFamily"));
  await styleRow("headingFontColor").getByLabel("Same as").click();
  await page.locator(".menu-item", { hasText: "Accent colour" }).click();
  check("a colour can be the same as another", (await styled(".heading", "color")) === "rgb(146, 38, 16)" && (await styleRow("headingFontColor").innerText()).includes("Same as Accent colour"), await styled(".heading", "color"));
  await styleRow("headingFontColor").getByLabel("Reset").click();
  check("...or be reset", (await styled(".heading", "color")) === "rgb(0, 0, 255)");
  await page.locator(".layout-editor-style summary", { hasText: "Spacing" }).click();
  const gapBefore = await styled(".statblock-content", "padding");
  await styleRow("contentPadding").locator('input[type="range"]').evaluate((el) => { el.value = "2"; el.dispatchEvent(new Event("input")); });
  check("spacing with a slider keeps its unit", gapBefore === "7px" && (await styled(".statblock-content", "padding")) === "28px", [gapBefore, await styled(".statblock-content", "padding")]);
  await page.locator(".layout-editor-modes button", { hasText: "Dark" }).click();
  await setTo("backgroundColor", "#101010");
  check("dark mode can have its own", (await styled(".statblock-content", "backgroundColor")) === "rgb(16, 16, 16)");
  await page.locator(".layout-editor-modes button", { hasText: "Light" }).click();
  check("...which light mode doesn't get", (await styled(".statblock-content", "backgroundColor")) === "rgb(253, 241, 220)");
  await page.locator(".layout-editor-modes button", { hasText: "Both" }).click();
  if (process.env.SHOT) await page.locator(".layout-editor").screenshot({ path: process.env.SHOT.replace(".png", "-style.png") });
  check("nothing is stored before Save", JSON.stringify(await cssNow()) === '{"primaryColor":"#123456"}', await cssNow());
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await wait(page, 700);
  check("Save stores the style, only what was set", JSON.stringify(await cssNow()) === JSON.stringify({ primaryColor: "#0000ff", headingFontSize: "40px", headingFont: '"Avenir Next LT Pro"', contentPadding: "2em", obsidian: { backgroundColor: "#101010" } }), await cssNow());
  const inNote = await page.evaluate(() => { const s = (q, p) => getComputedStyle(document.querySelector("#out " + q))[p]; return [s(".section-header, #out .heading", "color"), s(".heading", "fontSize"), s(".statblock-content", "padding")]; });
  check("...and notes look the same", inNote.join() === "rgb(0, 0, 255),40px,28px", inNote);
  while (await page.getByLabel("Undo").isEnabled()) await page.getByLabel("Undo").click();
  await settle();
  check("undo takes back dragging in one go, and it all", (await styled(".heading", "color")) === "rgb(18, 52, 86)" && (await styled(".heading", "fontSize")) === "23px" && (await styled(".statblock-content", "padding")) === "7px");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await wait(page, 700);
  check("...and can be saved too", JSON.stringify(await cssNow()) === '{"primaryColor":"#123456"}', await cssNow());
  await openEditorAgain();
  await panelTab(1);

  // Buttons, undo and redo
  await click("e6");
  await page.getByLabel("Move into the group next to it").click();
  await settle();
  check("buttons move it", (await order()) === "e1 e2(e3(e4 e5 e6)) e7 e8(e9(e10)) e11", await order());
  await page.getByLabel("Move out of its group").click();
  await page.getByLabel("Move out of its group").click();
  await settle();
  check("...step by step", (await order()) === "e1 e2(e3(e4 e5)) e6 e7 e8(e9(e10)) e11", await order());
  await page.locator(".layout-editor-stage").press("Control+z");
  await page.getByLabel("Undo").click();
  await page.locator(".layout-editor-stage").press("Control+z");
  await settle();
  check("undo goes back all the way", (await order()) === start0 && (await page.getByLabel("Undo").isDisabled()), await order());
  await page.locator(".layout-editor-stage").press("Control+Shift+z");
  await settle();
  check("redo", (await order()) === "e1 e2(e3(e4 e5 e6)) e7 e8(e9(e10)) e11", await order());
  await page.getByLabel("Undo").click();
  await settle();

  // Dragging
  const drag = async (from, to, dx, dy, drop = true) => {
    if (from === "e2") { await click("e6"); await page.locator(".layout-editor-crumb", { hasText: "Defences" }).click(); }
    else await click(from);
    const a = await page.locator(".layout-editor-grip").boundingBox();
    const b = await at(to).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * dx, b.y + b.height * dy, { steps: 6 });
    if (drop) { await page.mouse.up(); await settle(); }
  };
  await drag("e7", "e4", 0.2, 0.5, false);
  const line = await page.locator(".layout-editor-line").innerText();
  const still = await order();
  if (process.env.SHOT) await page.locator(".layout-editor").screenshot({ path: process.env.SHOT.replace(".png", "-drag.png") });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await settle();
  check("dragging shows where it will land and moves nothing yet", line === "in Row" && still === start0, [line, still]);
  check("...and Escape lets go without a change", (await order()) === start0 && (await page.getByLabel("Undo").isDisabled()), await order());
  await drag("e7", "e4", 0.2, 0.5);
  check("dropping beside an element in a row", (await order()) === "e1 e2(e3(e7 e4 e5) e6) e8(e9(e10)) e11", await order());
  await drag("e7", "e1", 0.5, 0.1);
  check("...and back out, to the top", (await order()) === "e7 e1 e2(e3(e4 e5) e6) e8(e9(e10)) e11", await order());
  await drag("e2", "e10", 0.5, 0.8);
  check("...a whole group into a condition", (await order()) === "e7 e1 e8(e9(e10 e2(e3(e4 e5) e6))) e11", await order());
  for (let i = 0; i < 3; i++) await page.locator(".layout-editor-stage").press("Control+z");
  await settle();
  check("...all undone", (await order()) === start0, await order());

  await click("e7");
  await page.getByLabel("Move up").click();
  await menu();
  await page.evaluate(() => window.__menu.find((i) => /Discard/.test(i.title)).click());
  await settle();
  const discarded = await order();
  await page.getByLabel("Undo").click();
  await settle();
  check("discarding goes back to what's saved, and can be undone", discarded === start0 && (await order()) !== start0, [discarded, await order()]);
  await page.getByLabel("Undo").click();
  await settle();

  // Adding, changing, removing
  await panelTab(1);
  await click("e7");
  await page.getByLabel("Add before").click();
  await page.locator(".layout-editor-adder input").fill("lair");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(".png", "-add.png") });
  await page.keyboard.press("Enter");
  await settle();
  check("adding a field puts it there, with a sample", (await order()) === "e1 e2(e3(e4 e5) e6) new e7 e8(e9(e10)) e11" && /Lair actions/.test(await page.locator(".is-selected").innerText()), [await order(), await page.locator(".is-selected").innerText()]);
  const heading = page.locator(".layout-editor-panel .setting-item").filter({ hasText: "Heading" }).locator("input");
  await heading.fill("");
  await heading.pressSequentially("Battlefield");
  await settle();
  check("typing in the panel shows at once and keeps the box", /Battlefield/.test(await page.locator(".is-selected").innerText()) && (await heading.evaluate((e) => e === document.activeElement)));
  await page.getByLabel("Undo").click();
  await settle();
  check("...undone in one go", /Lair actions/.test(await page.locator(".is-selected").innerText()), await page.locator(".is-selected").innerText());
  for (const [what, name] of [["divider", "Divider"], ["row", "Row"], ["pet mood", "Pet mood"]]) {
    await page.getByLabel("Add after").click();
    await page.locator(".layout-editor-adder input").fill(what);
    await page.locator(".layout-editor-choice").first().click();
    await settle();
    check(`adding: ${name}`, (await trail()) === `Statblock › ${name}`, await trail());
  }
  await page.getByLabel("Add after").click();
  await page.locator(".layout-editor-adder input").fill("stats");
  await page.locator(".layout-editor-choice").first().click();
  await settle();
  await page.locator('.layout-editor-panel input[type="color"][aria-label="Behind saves"]').evaluate((el) => { el.value = "#ff8800"; el.dispatchEvent(new Event("input")); });
  await settle();
  check("the ability table's own colours, live", (await styled(".statblock-abilities td.save", "backgroundColor")) === "rgb(255, 136, 0)");
  await page.getByLabel("Reset: Behind saves").click();
  await settle();
  check("...and back", (await styled(".statblock-abilities td.save", "backgroundColor")) === "rgba(0, 0, 0, 0)", await styled(".statblock-abilities td.save", "backgroundColor"));
  await page.getByLabel("Remove", { exact: true }).click();
  await settle();
  await click("e11");
  await page.locator(".layout-editor-stage").press("Delete");
  await settle();
  check("Delete removes the element", (await at("e11").count()) === 0);

  // Saving
  const stored = async () => (await ours(page)).statblocks.layouts[0];
  const noteText = () => page.evaluate(() => document.querySelector("#out").innerText);
  check("nothing is stored before Save", (await stored()).blocks.length === 5 && /Not saved/.test(await page.locator(".layout-editor-bar").innerText()));
  await click("e4");
  await page.locator(".layout-editor-panel .setting-item").filter({ hasText: "Label" }).locator("input").fill("Shield");
  await settle();
  const before = await noteText();
  await page.evaluate(() => { window.FantasyStatblocks; const l = window.__plugin.settings.statblocks.layouts[0]; l.cssProperties.primaryColor = "#abcdef"; }); // changed elsewhere meanwhile
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await wait(page, 700);
  const saved = await stored();
  check("Save stores the blocks and keeps the colours", saved.blocks.length === 8 && JSON.stringify(saved.blocks).includes("Shield") && saved.cssProperties.primaryColor === "#abcdef", saved);
  check("...backs up what was there", (await page.evaluate(() => [...window.__app.disk].some(([k, v]) => k.startsWith("Statblock Backups/") && v.includes('"e11"')))));
  check("...and statblocks on screen follow", /Armor/.test(before) && /Shield/.test(await noteText()), await noteText());
  check("...with nothing left to save", !/Not saved/.test(await page.locator(".layout-editor-bar").innerText()));

  await page.getByLabel("Undo").click();
  check("...and undo still works after it", (await page.getByRole("button", { name: "Save", exact: true }).isEnabled()) && /Armor/.test(await trail()), await trail());
  await page.getByLabel("Redo").click();
  await settle();
  check("...as does redo", !(await page.getByRole("button", { name: "Save", exact: true }).isEnabled()));

  // Scripts
  const code = page.locator(".layout-editor-panel .cm-content");
  const write = async (text, n = 0) => { await code.nth(n).click(); await page.keyboard.press("Control+a"); await page.keyboard.insertText(text); await wait(page, 750); };
  const outcome = (n = 0) => page.locator(".layout-editor-panel .layout-editor-outcome").nth(n).innerText();
  const panel = page.locator(".layout-editor-panel");
  const foldOpen = async (name) => { const d = panel.locator("details", { has: page.locator("summary", { hasText: new RegExp(`^${name}$`) }) }); if (!(await d.evaluate((e) => e.open))) await d.locator("summary").click(); };
  const setting = (name) => panel.locator(".setting-item").filter({ has: page.locator(".setting-item-name", { hasText: new RegExp(`^${name}$`) }) });
  await click("e4");
  await foldOpen("Script");
  const noticesBefore = await page.evaluate(() => window.__notices.length);
  await write('return monster.ac + " (hide)"');
  check("a script shows what it gives, and on the statblock", (await outcome()) === "Gives: 18 (hide)" && /18 \(hide\)/.test(await at("e4").innerText()), [await outcome(), await at("e4").innerText()]);
  await write("const a = 1;\nreturn a +");
  check("...a mistake is said with its line, and marked on the statblock", /^Mistake on line 2: /.test(await outcome()) && /has-mistake/.test(await at("e4").getAttribute("class")), await outcome());
  await write("return 1;\n");
  await write("// first\nreturn monster.nothing.here");
  check("...as is one that shows when it runs", /^Line 2: .*nothing|^Line 2: .*undefined/.test(await outcome()) && /Script: Line 2/.test(await at("e4").innerText()), [await outcome(), await at("e4").innerText()]);
  await write("for (let i = 0; i < 5;) {}\nreturn 1");
  check("...a loop without end doesn't hang", /a loop in it never ends/.test(await outcome()), await outcome());
  check("...all without notices or frames left behind", (await page.evaluate(() => window.__notices.length)) === noticesBefore && (await page.locator("iframe").count()) === 0);
  await write("monster.ac + 1");
  check('a forgotten "return" is pointed out', /leave out "return"/.test(await outcome()), await outcome());
  await write('return "AC " + monster.ac');
  await pickList();
  await page.locator(".suggestion-item", { hasText: "Saved Ogre" }).click();
  await settle();
  check("it follows the creature shown", (await outcome()) === "Gives: AC 11", await outcome());
  await panel.getByLabel("Larger window").first().click();
  const large = page.locator(".layout-editor-code-modal .cm-content");
  await large.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(' + "!"');
  await wait(page, 750);
  check("it can be written in a larger window", /AC 11!/.test(await page.locator(".layout-editor-code-modal .layout-editor-outcome").innerText()) && /AC 11!/.test(await at("e4").innerText()), await at("e4").innerText());
  await page.evaluate(() => document.querySelector(".modal-container").remove());
  await page.getByLabel("Undo").click();
  await settle();
  check("typing a script is undone in one go", /^Shield\s*11$/.test((await at("e4").innerText()).trim()), await at("e4").innerText());

  // Conditions
  const tags = () => stage.locator(".statblock-edit-tag").allInnerTexts();
  await click("e10");
  await page.locator(".layout-editor-crumb", { hasText: "Only if" }).click();
  check("a condition says whether it's true", (await outcome()) === "Not true for Saved Ogre." && !(await tags())[0].includes("✓"), [await outcome(), await tags()]);
  await write("return monster.hp > 20");
  check("...as does the statblock", (await outcome()) === "True for Saved Ogre." && (await tags()).join() === "✓ Only if: monster.hp > 20", [await outcome(), await tags()]);
  await write("return monster.name");
  check("...something that only looks true isn't", /only true counts/.test(await outcome()) && !(await tags())[0].includes("✓"), await outcome());
  await write("return monster.hp > 100");
  await page.getByRole("button", { name: 'Add "otherwise"' }).click();
  await settle();
  check('"otherwise" is shown if nothing else is', (await tags()).join() === "Only if: monster.hp > 100,✓ Otherwise", await tags());
  await page.getByRole("button", { name: "Add condition" }).click();
  await settle();
  check("a new condition goes before it, and says that it needs a script", (await tags()).length === 3 && (await tags())[2] === "✓ Otherwise" && /never shown/.test(await outcome(1)), [await tags(), await outcome(1)]);
  await panel.getByLabel("Remove condition 2").click();
  await panel.getByLabel("Move condition 2 up").click();
  await settle();
  check("conditions can be moved and removed", (await tags()).join() === "Otherwise,Only if: monster.hp > 100", await tags());
  await page.getByLabel("Undo").click();
  await settle();
  if (process.env.SHOT) await page.locator(".layout-editor").screenshot({ path: process.env.SHOT.replace(".png", "-if.png") });

  // A script element, a button, another layout
  const add = async (what) => { await page.getByLabel("Add after").click(); await page.locator(".layout-editor-adder input").fill(what); await page.locator(".layout-editor-choice").first().click(); await settle(); };
  await click("e7");
  await add("own javascript");
  await write("return 5");
  check("a script element has to return an element", /Has to return an element/.test(await outcome()), await outcome());
  await write('const el = createDiv();\nel.setText("Made for " + monster.name);\nreturn el;');
  check("...and then shows it", (await outcome()) === "Works for Saved Ogre." && /Made for Saved Ogre/.test(await stage.innerText()), await outcome());
  await add("runs a command");
  await setting("Icon").getByRole("button", { name: "Choose" }).click();
  await page.locator(".suggestion-item", { hasText: "dog" }).click();
  await settle();
  await setting("Command").getByRole("button", { name: "Choose" }).click();
  await page.locator(".suggestion-item", { hasText: "dark" }).click();
  await settle();
  check("a button gets an icon and a command", /dog/.test(await setting("Icon").innerText()) && /Use dark mode/.test(await setting("Command").innerText()) && (await stage.locator('[data-icon="dog"]').count()) === 1);
  await foldOpen("Script");
  await write("window.__pressed = true;");
  check("...its script is checked but not run", /No mistakes/.test(await outcome()) && (await page.evaluate(() => window.__pressed)) === undefined);
  await add("everything in it");
  check("another layout can be put in, but not one with this in it", (await setting("Layout").locator("option").allInnerTexts()).join() === "Choose one,Other", await setting("Layout").locator("option").allInnerTexts());
  await setting("Layout").locator("select").selectOption({ label: "Other" });
  await settle();
  check("...and is drawn", (await page.locator(".is-selected").innerText()).includes("Armor"), await page.locator(".is-selected").innerText());

  // The layout itself
  await page.locator(".layout-editor-crumb", { hasText: "Statblock" }).click();
  await setting("Name").locator("input").fill("Other");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await wait(page, 300);
  check("a layout can't have another's name", (await stored()).name === "Mine" && (await page.evaluate(() => window.__notices.at(-1))) === "Not saved yet: another layout has this name.", await page.evaluate(() => window.__notices.at(-1)));
  await setting("Name").locator("input").fill("My creatures");
  check("a new name comes with what it means for notes", /layout: Mine/.test(await setting("Name").innerText()));
  await setting("At most").locator("input").fill("3");
  await setting("Width").locator("input").fill("250");
  await foldOpen("Dice rules");
  await panel.getByRole("button", { name: "Change" }).click();
  await settle();
  check("the usual dice rules can be changed, each tried on its example", (await panel.getByLabel(/^Remove rule/).count()) === 3 && (await outcome(0)) === 'Finds "+10 to hit"' && (await outcome(1)) === "Rolls 1d20+10", [await outcome(0), await outcome(1), await panel.getByLabel(/^Remove rule/).count()]);
  await setting("Pattern").first().locator("input").fill("(");
  await wait(page, 750);
  check("...a pattern with a mistake is pointed out", /Invalid regular expression|Unterminated/.test(await outcome(0)), await outcome(0));
  await click("e4");
  await foldOpen("Script");
  await write("return (");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await wait(page, 700);
  const whole = await stored();
  check("saving stores all of it, and names a script that's wrong", whole.name === "My creatures" && whole.columns === 3 && whole.columnWidth === 250 && whole.diceParsing.length === 3 && (await page.evaluate(() => window.__notices.some((n) => /mistake in a script of: Shield/.test(n)))) && !/Not saved/.test(await page.locator(".layout-editor-bar").innerText()), [whole.name, whole.columns, whole.columnWidth, await page.evaluate(() => window.__notices.at(-1))]);
  await write("return monster.ac");
  await page.keyboard.press("Control+s");
  await wait(page, 700);
  check("Ctrl+S saves from a script too", !JSON.stringify((await stored()).blocks).includes("return ("));
  check("a note with the new name draws it", /Shield/.test(await draw(page, "name: Wolf\nac: 13\nlayout: My creatures\n")));
  await pickList();
  await page.locator(".suggestion-item", { hasText: "Wolf" }).click();
  await settle();

  // Real columns, and closing with changes
  await page.getByLabel("Preview real columns").click();
  await settle();
  check("the preview is the statblock as notes show it", (await stage.locator("[data-block]").count()) === 0 && /Shield/.test(await stage.innerText()));
  await page.getByLabel("Preview real columns").click();
  await settle();
  await click("e7");
  await page.locator(".layout-editor-stage").press("Alt+ArrowUp");
  await settle();
  const unsaved = await order();
  await page.evaluate(async () => { const leaf = window.__app.leaves.at(-1); await leaf.view.onClose(); leaf.view.unload(); leaf.view.containerEl.remove(); leaf.detach(); });
  await openEditor();
  await wait(page, 700);
  check("closing with changes keeps them for next time", (await order()) === unsaved && (await page.evaluate(() => window.__notices.some((n) => /aren't saved/.test(n)))), [await order(), unsaved]);
  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ the Bestiary view in Bases
async function bases() {
  const creature = (name, fields, environment = "") => `---\nstatblock: inline\nenvironment: ${environment}\n---\n\`\`\`statblock\nname: ${name}\nac: 12\n${fields}\n\`\`\`\n`;
  const page = await start({ disk: { [FS_FILE]: JSON.stringify(fsData) }, notes: {
    "Creatures/Wolf.md": creature("Wolf", "cr: 1/4\ntype: beast\nsize: Medium", "Forest"),
    "Creatures/Lich.md": creature("Lich", "cr: 21\ntype: undead\nsize: Medium\ncr_role: Boss", "Crypt"),
    "Creatures/Ogre.md": creature("Ogre", "cr: 2\ntype: giant\nsize: Large", "Hills"),
    "Creatures/Young Ogre.md": creature("Young Ogre", "extends: Ogre\nsize: Medium"),
    "Creatures/Elsewhere.md": creature("Elsewhere", "cr: 3"),
    "Creatures/New.md": creature("New Monster", "cr: 0"),
  } });
  await page.evaluate(() => {
    const saved = (window.__saved = {});
    const config = { get: (k) => saved[k], set: (k, v) => { if (v === null) delete saved[k]; else saved[k] = v; }, getOrder: () => ["file.name", "note.tags"], getDisplayName: (id) => id.slice(5) };
    window.__open = () => {
      window.__view?.unload();
      const view = (window.__view = window.__bases["owlbear-bestiary"].factory({ config }, document.body));
      view.load();
      window.__app.workspace.trigger("fantasy-statblocks:bestiary:updated"); // before the base has its notes
      const files = [...window.__app.notes.values()].filter((f) => f.basename !== "Elsewhere");
      view.data = { data: files.map((file) => ({ file, getValue: () => ({ renderTo: (el) => el.setText(`tag of ${file.basename}`) }) })) };
      view.onDataUpdated();
    };
    window.__open();
  });
  const list = () => page.evaluate(() => [...document.querySelectorAll(".bestiary-view tbody tr")].map((r) => r.firstElementChild.textContent).join());
  const choose = (label, value) => page.locator(`.bestiary-view select[aria-label="${label}"]`).selectOption(value);
  check("the bestiary view lists named creatures from the base's notes", (await list()) === "Lich,Ogre,Wolf,Young Ogre", await list());
  // Opened before the creatures are read, as when Obsidian starts with a base open
  const early = await page.evaluate(() => {
    const warnings = (window.__warnings = []);
    const warn = console.warn;
    console.warn = (...args) => { warnings.push(args.join(" ")); warn(...args); };
    window.__plugin.commands.find((c) => c.id === "parse-frontmatter").callback();
    const resolved = window.FantasyStatblocks.isResolved();
    window.__open();
    return [resolved, document.querySelector(".bestiary-view").innerText];
  });
  check("the command palette can list our commands meanwhile", (await palette(page)).length === 0, await palette(page));
  await wait(page, 700);
  check("opened too early, it waits without complaining", early[0] === false && /Reading creatures/.test(early[1]) && (await page.evaluate(() => window.__warnings.length)) === 0, early);
  check("...and fills in when they're read", (await list()) === "Lich,Ogre,Wolf,Young Ogre", await list());
  await page.getByRole("button", { name: "CR", exact: true }).click();
  check("...sorted by CR, inherited ones too", (await list()) === "Wolf,Ogre,Young Ogre,Lich", await list());
  await page.getByRole("button", { name: "CR", exact: true }).click();
  check("...and the other way", (await list()) === "Lich,Ogre,Young Ogre,Wolf", await list());
  const lich = await page.locator(".bestiary-view tbody tr").first().innerText();
  check("...with the statblock's values, the environment and the base's own properties", /Lich\s+21\s+Boss\s+undead\s+Medium\s+12\s+Crypt\s+tag of Lich/.test(lich), lich);
  const unset = await page.evaluate(() => [...document.querySelectorAll(".bestiary-view-filters > select, .bestiary-view-pick > button")].map((s) => s.selectedOptions?.[0]?.textContent ?? s.textContent).join());
  check("unset filters say what they filter", unset === "CR from,CR to,Any type,Any size,Any role,Any environment", unset);
  await choose("CR to", "2");
  const pick = (key, ...values) => (async () => {
    await page.getByRole("button", { name: `Filter by ${key}` }).click();
    for (const v of values) await page.locator(".bestiary-view-options:not(.is-hidden) label").filter({ hasText: v }).click();
  })();
  await pick("type", "beast", "undead", "giant");
  check("several can be ticked in one go", (await page.locator(".bestiary-view-options:not(.is-hidden)").count()) === 1 && (await page.evaluate(() => window.__saved.type.join())) === "beast,undead,giant");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator(".bestiary-view-options:not(.is-hidden) label").filter({ hasText: "giant" }).click();
  check("...and any of them will do", (await list()) === "Wolf", await list());
  await page.locator(".bestiary-view-count").click();
  check("a click elsewhere closes the list", (await page.locator(".bestiary-view-options:not(.is-hidden)").count()) === 0);
  await pick("type", "undead", "beast");
  await page.keyboard.press("Escape");
  check("unticking everything drops the filter; Escape closes the list", !("type" in (await page.evaluate(() => window.__saved))) && (await list()) === "Ogre,Young Ogre,Wolf" && (await page.locator(".bestiary-view-options:not(.is-hidden)").count()) === 0, await list());
  await page.evaluate(() => { window.__saved.size = "Medium"; window.__open(); }); // one value, as the first version saved it
  check("filters combine", (await list()) === "Young Ogre,Wolf", await list());
  await page.evaluate(() => window.__open());
  check("...and are kept in the base, like the sort", (await list()) === "Young Ogre,Wolf", await list());
  await page.locator(".bestiary-view").getByRole("button", { name: "Clear" }).click();
  await page.locator(".bestiary-view-search").pressSequentially("ogre");
  check("search narrows as you type", (await list()) === "Ogre,Young Ogre" && Object.keys(await page.evaluate(() => window.__saved)).join() === "sortColumn,sortDescending", await list());

  await page.evaluate((t) => window.__app.save("Creatures/Ogre.md", t), creature("Ogre King", "cr: 7\nsize: Large"));
  await wait(page, 700);
  check("a renamed creature updates the list, keeping the search", (await list()).startsWith("Ogre King") && (await page.locator(".bestiary-view-search").inputValue()) === "ogre", await list());
  await page.locator(".bestiary-view tbody tr").first().click();
  await wait(page, 400);
  const pane = await page.evaluate(() => window.__app.leaves.map((l) => l.view?.contentEl?.innerText).join());
  check("clicking a creature shows it in the Creature pane", /Ogre King/.test(pane), pane);
  await page.locator(".bestiary-view tbody tr a").first().click({ modifiers: ["Control"] });
  check("Ctrl+click opens the note", JSON.stringify(await page.evaluate(() => window.__opened)) === '[["Creatures/Ogre.md","","tab"]]');
  await page.evaluate(() => {
    window.__opened = [];
    window.__app.workspace.on("hover-link", (h) => (window.__hovered = [h.linktext, h.source]));
    window.__app.leaves[0].view.contentEl.dataset.before = window.__app.leaves[0].view.contentEl.innerText;
  });
  await page.getByRole("button", { name: "Open note: Young Ogre" }).click();
  const opened = await page.evaluate(() => { const el = window.__app.leaves[0].view.contentEl; return [JSON.stringify(window.__opened), window.__hovered?.join(), el.dataset.before === el.innerText]; });
  check("the note button previews and opens the note, and leaves the pane alone", opened.join("|") === '[["Creatures/Young Ogre.md","","tab"]]|Creatures/Young Ogre.md,owlbear-bestiary|true', opened);
  await page.evaluate(() => window.__view.unload());
  check("closing the base removes the view", (await page.locator(".bestiary-view").count()) === 0 && page.errors.length === 0, page.errors);
  await page.close();
}

// ------------------------------------------------------------ problems, new creatures, suggestions, ability table
async function writing() {
  const code = 'const modCol = "#c8b8d4";\nconst saveCol = "#c5a8cd";\nconst statAbbr = ["Str", "Dex", "Con", "Int", "Wis", "Cha"];\n// stat-table ability-abbr-cell modifier-cell saving-throw-cell\nconst css = `table{ padding: 4px; border: 3px solid } table.stat-table th.header-cell {\n color: red;\n font-size: 0.6em; }`;';
  const layout = structuredClone(newLayout);
  Object.assign(layout, { id: "own1", name: "Own" });
  layout.blocks.push({ type: "inline", id: "c1", properties: [], nested: [{ type: "javascript", id: "c2", code }] });
  layout.blocks.push({ type: "ifelse", id: "c3", conditions: [{ condition: "return monster.cr_role", nested: [block("c4", "property", ["damage_immunities"])] }] });
  layout.blocks.push({ type: "spells", id: "c5", properties: ["spells"] });
  layout.blocks.push({ type: "javascript", id: "c6", code: "if (monster.boom) throw new Error('kaboom')" });
  const page = await start({ disk: { [FS_FILE]: JSON.stringify({ ...fsData, layouts: [layout], default: "own1" }) }, notes: { "Creatures/T.md": note("New Monster", 1), "Creatures/Wolf.md": note("Wolf", 13) } });
  const names = () => page.evaluate(() => window.FantasyStatblocks.getBestiaryNames().join());

  const wrong = await draw(page, 'name: Wolf\ndesc: "a\nb"\nac: 12: 3\n');
  check("a mistake is shown in the note, with its line and reason", /problem on line 4/.test(wrong) && /ac: 12: 3/.test(wrong) && /second colon/.test(wrong), wrong);
  const quiet = [await draw(page, ""), await draw(page, "name: New Monster\ncr: 0\nstats: [10,10,10,10,10,10]\nac:\nactions:\n  - name:\n    desc:\n")];
  check("a new, empty statblock says so quietly", quiet.every((t) => t.trim() === "New creature, nothing to show yet"), quiet);
  check("a failing layout script says so, and the rest is drawn", /JavaScript block in this layout failed: kaboom/.test(await draw(page, "name: Wolf\nac: 13\nboom: 1\n")) && (await page.locator("#out .statblock-heading, #out h2, #out .heading").count()) > 0);
  check("the template's placeholder isn't in the bestiary", (await names()) === "Saved Ogre,Wolf", await names());
  await page.evaluate((t) => window.__app.save("Creatures/T.md", t), note("Imp", 1));
  await wait(page, 300);
  await page.evaluate((t) => window.__app.save("Creatures/T.md", t), note("New Monster", 1));
  await wait(page, 300);
  check("...and a creature reset to it is dropped", (await names()) === "Saved Ogre,Wolf", await names());

  const table = await draw(page, "name: Wolf\nstats: [8, 14, 10, 10, 10, 10]\nsaves:\n  - dexterity: 6\n  - Con: +3\nspells:\n  - \"Casts:\"\n  - Cantrips: light\n  - 1st level: \"\"\n  - 2nd level:\nactions:\n  - name:\n    desc:\n");
  const cells = await page.evaluate(() => [...document.querySelectorAll("#out .statblock-abilities tr")].map((r) => [...r.children].map((c) => c.textContent).join(" ")));
  check("the scripted ability table became the standard block", cells[1] === "Str -1 -1 Dex +2 +6 Con +0 +3" && cells[2] === "Int +0 +0 Wis +0 +0 Cha +0 +0", cells);
  const look = await page.evaluate(() => { const g = (s) => getComputedStyle(document.querySelector(`#out .statblock-abilities ${s}`)); return [g("td.modifier").backgroundColor, g("td.save").backgroundColor, g("td.save").paddingTop, g("td.save").borderTopWidth]; });
  check("...with the script's colours and spacing", look.join() === "rgb(200, 184, 212),rgb(197, 168, 205),4px,3px", look);
  check("...after backing up the layout", (await page.evaluate(() => [...window.__app.disk].filter(([k, v]) => /before-(change|import)/.test(k) && v.includes("saving-throw-cell")).length)) > 0);
  check("empty spell levels and unnamed actions aren't shown", /Cantrips/.test(table) && !/1st level|2nd level|Actions/.test(table), table);

  // Picking fields in the editor, as Obsidian drives it.
  const pick = (lines, field, line = lines.length - 1) =>
    page.evaluate(([lines, field, line]) => {
      const s = window.__suggest;
      const editor = {
        lines: [...lines], lineCount() { return this.lines.length; }, getValue() { return this.lines.join("\n"); }, getLine(n) { return this.lines[n]; },
        getRange(a, b) { return [...this.lines.slice(0, b.line), this.lines[b.line].slice(0, b.ch)].join("\n"); },
        replaceRange(t, a, b) { this.lines.splice(a.line, b.line - a.line + 1, ...(this.lines[a.line].slice(0, a.ch) + t + this.lines[b.line].slice(b.ch)).split("\n")); },
        setCursor(l, c) { this.cursor = [l, c]; },
      };
      const at = s.onTrigger({ line, ch: lines[line].length }, editor, null);
      if (!at) return null;
      s.context = { ...at, editor };
      const offered = s.getSuggestions(s.context);
      if (offered.includes(field)) s.selectSuggestion(field);
      return { offered, lines: editor.lines, cursor: editor.cursor };
    }, [lines, field, line]);
  const top = ["```statblock", "name: Imp", "cr: 5", "stats: [10,10,10,18,10,10]"];
  const offered = (await pick([...top, "a"], "none")).offered;
  check("fields from conditions and scripts are suggested", ["ac", "actions", "damage_immunities", "saves", "bestiary"].every((f) => offered.includes(f) || !f.includes("a")), offered);
  const spells = await pick([...top, "spe"], "spells");
  check("picking spells adds the whole list, filled in", spells.lines[5] === '  - "The Imp is a 5th-level spellcaster. Its spellcasting ability is Intelligence (spell save DC 15, +7 to hit with spell attacks). It has the following spells prepared:"' && spells.lines.length === 16 && spells.cursor.join() === "6,25", spells);
  const actions = await pick([...top, "act"], "actions");
  check("picking actions leaves the cursor on the name", actions.lines.slice(4).join("|") === 'actions:|  - name: |    desc: ""' && actions.cursor.join() === "5,10", actions);
  check("nothing is suggested in the middle of quoted text", (await pick([...top, 'tactics: "Runs.', "act"], "actions")) === null);

  const colon = await pick([...top, "actions:"], "actions");
  check("typing a field with its colon offers its default too", colon.offered.join() === "actions" && colon.lines.slice(4).join("|") === 'actions:|  - name: |    desc: ""' && colon.cursor.join() === "5,10", colon);
  check("...unless it has nothing to add, or has a value", (await pick([...top, "type:"], "")).offered.length === 0 && (await pick([...top, "actions:", "  - name: Bite"], "", 4)) === null);
  const template = ["```statblock", "name: Imp", "type:", "saves:", "#  - strength: 0", "actions:", "#  - name:", "reactions:", "  - name: Parry", "", "```"];
  const after = await pick([...template.slice(0, 9), "act", "```"], "actions", 9);
  check("picking a field that's there but empty fills it in there", after.lines.join("|") === '```statblock|name: Imp|type:|saves:|#  - strength: 0|actions:|  - name: |    desc: ""|#  - name:|reactions:|  - name: Parry|```' && after.cursor.join() === "6,10" && !after.offered.includes("reactions"), after);
  const above = await pick([...template.slice(0, 2), "sav", ...template.slice(2)], "saves", 2);
  check("...also below the cursor", above.lines.slice(0, 5).join("|") === "```statblock|name: Imp|type:|saves: []|#  - strength: 0" && above.cursor.join() === "3,8", above);
  const inPlace = await pick(template, "actions", 5);
  check("...and with the cursor on it", inPlace.offered.join() === "actions" && inPlace.lines.slice(5, 9).join("|") === 'actions:|  - name: |    desc: ""|#  - name:', inPlace);

  const saves = await pick([...top, "saves: [dex, c"], "con");
  check("inside saves, the abilities not yet in it are suggested", saves.lines.at(-1) === "saves: [dex, con" && saves.offered.join() === "con,cha" && (await pick([...top, "saves: [dex+1, "], "")).offered.join() === "str,con,int,wis,cha,all+1", saves);
  const skills = await pick([...top, "skillprof: [stealth, p"], "perception x2");
  check("...and skills with their expertise", skills.lines.at(-1) === "skillprof: [stealth, perception x2" && !(await pick([...top, "skillprof: [stealth, "], "")).offered.some((s) => s.startsWith("stealth")), skills);

  await page.evaluate(() => { const tab = window.__plugin.tabs[0]; document.body.append(tab.containerEl); tab.display(); });
  await page.getByRole("button", { name: "Statblocks", exact: true }).click();
  await page.locator(".setting-item").filter({ hasText: "Field Defaults" }).getByRole("button", { name: "Edit" }).click();
  const area = page.locator(".statblock-field-default").filter({ has: page.locator(".setting-item-name", { hasText: /^actions$/ }) }).locator("textarea");
  await area.fill("actions:\n  - name: Multiattack{cursor}\n    desc: \"\"");
  await area.blur();
  await wait(page);
  check("defaults can be changed in settings", (await pick([...top, "act"], "actions")).lines[5] === "  - name: Multiattack" && (await ours(page)).statblocks.fieldDefaults.actions.includes("Multiattack"));
  await page.evaluate(() => document.querySelector(".modal-container").remove());

  check("no errors", page.errors.length === 0, page.errors);
  await page.close();
}

await Promise.all([takeover(), settings(), pane(), variants(), inheritance(), environments(), proficiencies(), button(), builder(), inserting(), parties(), lineBreaks(), writing(), bases(), editor()]);
await browser.close();
await server();
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
