# Owlbear ↔ Obsidian Bestiary

Run combat in [Owlbear Rodeo](https://www.owlbear.rodeo) without leaving the map,
using the creatures in your Obsidian vault.

Two parts work together:

- **Obsidian Bestiary**: an Owlbear Rodeo extension (in `src/extension`, published from `docs/`).
- **Owlbear Bestiary Bridge**: an Obsidian plugin (in `src/plugin`, built into `dist/`) that
  draws your `statblock` code blocks and shares your bestiary
  with the extension over a local connection (`127.0.0.1`, port 27190). It also keeps your
  players, parties, encounters and token images, and draws `encounter` blocks, so
  Initiative Tracker isn't needed.

## What it does

**Tokens, statblocks and HP**
- **Link tokens to statblocks**: right-click one or more tokens → *Statblock & HP* →
  search your bestiary (pre-filled from the token name, so "Goblin 2" finds Goblin) → Enter.
  Every selected token gets its own HP from the statblock. Party PCs show up in the same
  search, so PC tokens can be linked too (initiative only, no HP).
- **Track HP**: right-click linked tokens and type `7` (damage), `+5` (heal), `=20` (set)
  or `max 30`. It applies to every selected token, so AoE damage is one step. HP can go
  below 0, and healing stops at max.
- **Changing a token's statblock:** *Change* in the same menu gives a linked token another creature
  (a thug that becomes the bandit captain) with that creature's HP, AC and initiative, and the token's
  picture is remembered for that creature in future encounters. *Temporary* does the same for this
  token only: its picture isn't saved. (The *Temporary* box can also be ticked when first linking.)
- **Numbered tokens**: several of the same creature become Goblin 1, Goblin 2, … (copy-pasted
  tokens get the next free number). Players see the number in the token's name plate
  ("Goblin 2"), so they can say which one they're attacking; a lone creature keeps its own
  label, and unlinking puts the original label back. Renaming a numbered token keeps the number
  on the new name ("Boss 2"). In your turn order a token goes by its statblock ("Goblin 1")
  unless you rename its plate to something else ("Mira"), so an NPC goblin stays distinct from the
  goblin enemies. Your GM-only HP text shows it as `#2 5/7`.
- **GM-only HP text** above linked tokens (green / amber when bloodied / red at 0 or below).
- **Creature pane follows your selection**: click a token in Owlbear and its statblock
  opens in the Creature pane in Obsidian. Spell `[[wikilinks]]` work as usual.

**Turn order** (toolbar icon → panel)
- The panel has two tabs: **Map** (the tokens on the map are the fight) and **Theatre** (see below). Party,
  Add creature, Encounters and Options are collapsible sections, closed until you open them; the turn order
  is always visible below, and your open/closed choices are remembered.
- Pick a party, or make or edit one in the panel (saved in the bridge plugin's settings in your
  vault). The last party is remembered.
- Each character in the party has a checkbox (everyone ticked); untick anyone who isn't playing and
  *Insert party* and *Re-pick tokens* leave them out. The ticks are remembered per party in your browser.
  Only PCs with a token on the map appear in the turn order, so tick another character and insert
  whenever someone joins.
- *Insert party* puts the ticked characters' tokens on the map in a row at the centre of your view,
  already linked. The first time, Owlbear's asset picker opens: tick your PC tokens and they're
  matched to PCs by name ("Berald" or "Berald Barclay" → Berald). The link from PC to image is
  saved in your vault, so after that it's one click. PCs already on the map are skipped (a token
  just named after a PC gets linked instead). *Re-pick tokens* chooses the images again.
  PC tokens already on the map are remembered too, so dragging the party in from your library
  once is another way to set it up.
- Every token has its own row and turn, but *Roll* gives each creature type one shared roll
  (d20 + Dex), so Goblin 1, 2 and 3 act back to back. A goblin added mid-fight joins their roll.
  *Reroll* rolls again for every monster and keeps the PCs' rolls. Type the PCs' rolls; any number can be edited. Ties go to monsters, but rows on the same
  initiative get small up/down arrows to put them in any order (players' list follows).
- Click a monster's HP in the panel to damage or heal it: `7`, `+5`, `=20` or `max 30`. Its
  statblock opens in the Creature pane at the same time, so resistances and immunities are in view.
- *Start* / *Next* / *Previous*: the active token gets a gold ring (only you see it), is
  selected so you can move it straight away, and its statblock opens in the Creature pane.
  Rounds are counted. Clicking a row's name selects its token too.
- The eye button holds a creature or PC back (not in the fight yet): it's skipped and left out of
  the players' list. It doesn't touch the token on the map. Hiding a token on the map only keeps
  it out of the players' list; it still takes its turn. HP never takes anyone out of the fight by itself:
  a monster at 0 HP or below keeps its turn until you press its skull.
- The skull button marks a monster as downed: it's greyed out, taken out of the turn order and the
  players' list, and its token is hidden on the map, so you can reuse the same token later. The heart that
  replaces the skull brings it back and asks *Full HP* or *Keep HP* (revealing the token or pressing its eye
  also brings it back, keeping its HP). The bin button removes it from combat entirely and deletes its token
  (two clicks; if Owlbear won't delete it, it's still out of the order). Both work on the Theatre tab too,
  where there are no tokens. During a fight a deleted token's initiative and marks are kept, so Owlbear's undo brings
  it back whole (its HP lives on the token); they're tidied up once the fight ends.
- **Players** see the same panel as a plain list: names and whose turn it is, never HP.
  Held, skulled and hidden-on-the-map monsters are left out.

- **Add creature** (search box and count, in both tabs; a partial name is completed to its best match first, press Enter or *Add* again to add it): on the Map tab the creature arrives as a hidden,
  linked, numbered token held out of the turn order until you reveal it, exactly like an encounter insert
  (the first time, Owlbear's asset picker opens for its image). On the Theatre tab it goes into the list.
- **Theatre tab**: run a fight with no tokens (a map doesn't even have to be loaded). The list is built from
  statblocks and characters: *Add creature*, *Add party* for the ticked characters, or *Add* on an encounter.
  Tokens and the map are ignored entirely: no turn ring, and selecting a token doesn't open its statblock.
  Switching back to Map leaves the map's order as you left it. Rolling, turns, holding back and HP work as
  usual (the HP chip opens the statblock, and so does clicking a name or pressing Next). The ⋯ menu changes
  the name players see (until you do, "Creature 1", "Creature 2", …; a name another creature already has gets
  a number); the bin removes a row; *Clear list* empties it (click twice). The list is stored in the room, so
  it's there next session. Players get the same names-only panel. *End* ends the fight and clears the list.
- **One fight at a time:** a Map fight and a Theatre fight don't run together. Players see whichever is running, and
  pressing *Start* on one tab while the other hasn't ended says so. Switching tabs to look is fine.
- **Lair action:** *+ Lair* adds a "Lair action" row at count 20 (it loses ties, so it comes after anything else on
  20; use the arrows to change that). Players see it in their list; the eye holds it back, the bin removes it, and
  *End* clears it on the Map tab.
- **Acts twice:** the ⋯ button on a creature's row has *Acts twice a round*, for solo bosses: it takes turns at count
  20 and count 10 whatever it rolled, the second turn shares its HP, and players see it twice. On the Theatre tab
  the same menu has the name players see.

Players otherwise only see token positions: HP text and turn rings are local to your browser.
The extension keeps a copy of the bestiary and parties, so linking, HP and turns keep working
if Obsidian disconnects; only the Creature pane needs the live connection.

**Encounters**
- `encounter` blocks use Initiative Tracker's syntax (`- 5: Gargoyle`, `- 2: Goblin, 10, 15`,
  `name:`, `party:` …), so existing blocks keep working. Each shows its creatures (click one to
  open it in the Creature pane) and a **Send to Owlbear** button. Only encounters you send appear
  in Owlbear, so the list holds what you plan to run. Blocks without a `name:` are called
  "Note › Heading". The command *Send encounter under cursor to Owlbear* does the same from the editor.
- In the panel, pick an encounter and press **Insert**: its monsters arrive **hidden**, one row
  per creature at the centre of your view, linked and numbered (Goblin 4, 5, … if some are already
  there). They're **held** (skipped, and not in the players' list) until you reveal
  the token on the map, which brings just that monster into the fight; you can also click the eye
  to bring one in early. *End* keeps monsters that are still waiting hidden held.
  The first time a creature is used, Owlbear's asset picker opens, searched by its name, with a
  notification saying which creature it's for ("Choose the token for Hobgoblin (2 of 3)"); the
  image is saved in your vault after that. Creatures not in your bestiary are placed
  as unlinked tokens. The bin button removes an encounter from the list (click twice); otherwise
  it stays for reuse.
- **Sizes:** Large creatures get a 2×2 token, Huge 3×3 and Gargantuan 4×4 (from the statblock's
  size). A token already that size, e.g. one you scaled in Owlbear's asset panel, is left alone.
  Even-sized tokens sit on grid corners and odd-sized ones in the middle of a square. Tiny, Small and
  Medium keep whatever scale the image has.
- **Max HP** checkbox (panel): new creatures start on their highest possible HP (all hit dice at their
  maximum, plus the Constitution modifier once per die: 13d8 with CON +2 is 104 + 26) instead of the average. It applies to encounter inserts,
  *Add to Owlbear* and linking tokens from the right-click menu; creatures without hit dice keep their
  average. A `Goblin, 10`-style HP in an encounter block still wins. Sizes and Max HP need the
  updated Owlbear Bestiary Bridge plugin.
- **Add to Owlbear** button on statblocks (see Install): adds one of that creature, handy for
  reinforcements: a hidden, linked token on the Map tab, or a row in the list on the Theatre tab. With no
  map open it goes in the Theatre list.

**Statblocks**
- `statblock` code blocks, layouts and the Creature pane come from
  [Fantasy Statblocks](https://github.com/javalent/fantasy-statblocks) 4.10.3 (MIT), whose code is now
  part of the plugin (`src/statblocks`). They also work on mobile; the Owlbear connection is desktop only.
- **Layout backups:** snapshots go to the `Statblock Backups` folder in your vault when Obsidian starts
  and before a layout is changed or deleted (the last 10 of each). Settings → Owlbear Bestiary Bridge →
  *Statblocks* → *Layout Backups* restores one layout or all of them.
- **Line breaks:** inside quotes, a line break (Shift+Enter) in a `statblock` block shows as one; no `\n`
  needed. Settings → *Statblocks* → *Convert \n to Line Breaks* rewrites the ones you already have, after
  showing which notes change, and can undo it.
- **Layouts:** the list has your own layouts and your default. The included ones for other games are under
  *Built-in Layouts*; a note that names one still uses it.
- Creatures you add or rename while the Creature pane is open turn up in it straight away.
- **Bestiary view** (Obsidian 1.10 or newer): in a Base, add a view and choose *Bestiary* as its layout. It
  lists the creatures of the base's notes straight from their statblocks, sorted by CR as a number, with
  search and filters for CR range, type, size, role and environment (tick as many of each as you like). The base's own filters choose the notes;
  its sort menu isn't used. Click a creature for the Creature pane, or the note button beside its name to open its
  note in a new tab (hover for a preview).
  Environment comes from an `environment` field in the statblock, or else the note's frontmatter.
- **Mistakes** in a `statblock` block are shown in the note, with the line and what's wrong. A block that
  only has the template's values says there's nothing to show yet, and joins your bestiary once it's named.
- **Field suggestions:** type a field's name in a `statblock` block to add it with its default text, such as
  the full spell list with save DC and attack bonus worked out from CR and stats. Change the defaults in
  Settings → *Statblocks* → *Field Defaults*. Spell levels you leave empty aren't shown.
- **Layout editor** (desktop): the pencil beside a layout in the settings opens it as a statblock you edit
  directly. Click an element to select it, drag it or use the buttons to move it, and press + to add a field,
  heading, row or divider. Nothing changes in your notes until you press Save, which backs up the layout
  first; there's undo and redo. *Show all fields* fills in what the creature doesn't have with faint samples.
  The *Colours* tab sets colours, fonts and spacing, for light and dark mode separately if you like; clicking
  an element opens the ones it uses, and a colour can be the same as another so they change together.
  With nothing selected, the *Layout* tab has the layout's name, columns and dice rules.
- **Scripts and conditions** in the layout editor: *Only if* elements, *Script* elements, and the *Script* and
  *Dice* parts of an element have a code box, with what it gives for the creature shown under it, or the
  mistake and its line. The mistake is marked on the statblock as well, and a ✓ is at the condition that
  applies. Loops that never end are stopped while you're editing (not in your notes).
- **Ability table:** a layout block with modifiers and saves; colours, text sizes and spacing are in its
  options.

**Coming from Fantasy Statblocks**: disable it and restart Obsidian. Your layouts, settings and saved
creatures are copied across, and its own files aren't touched, so you can go back by enabling it again.
Layouts that shared an internal ID (which made them delete together) get one each. Hotkeys for its
commands need setting again. While it's enabled, this plugin leaves statblocks to it.

**Coming from Initiative Tracker**: on first run the bridge plugin copies Initiative Tracker's
players, parties and saved encounters (the saved encounters land in Owlbear's encounter list).
Re-run it any time from settings or the command palette; it only adds what's missing. Then
disable Initiative Tracker and restart Obsidian so `encounter` blocks get the Send to Owlbear
button. Until then the command above works alongside it.

## Install

Requires Obsidian (desktop for the Owlbear half), and Owlbear Rodeo open in Obsidian's
web viewer (tested with Obsidian 1.13.7).

1. **Obsidian plugin**, with [BRAT](https://github.com/TfTHacker/obsidian42-brat):
   BRAT → *Add beta plugin* → `Gizmo73/owlbear-obsidian-bestiary` → latest version, then
   enable *Owlbear Bestiary Bridge* in Settings → Community plugins. BRAT keeps it updated
   from this repo's releases. (Manual alternative: copy `main.js`, `manifest.json` and
   `styles.css` from the latest release into `<vault>/.obsidian/plugins/owlbear-bestiary-bridge/`.)
   The status bar shows `Owlbear: waiting`, then `Owlbear: connected`.
2. **Owlbear extension**: Profile → Extensions → *Add Custom Extension* →
   `https://gizmo73.github.io/owlbear-obsidian-bestiary/manifest.json`, then enable it
   in your room.
3. **Add to Owlbear button** (optional): in the plugin's settings → Statblocks → your layout, set an
   *Action* block's callback to `try { OwlbearBridge.addToOwlbear(monster); } catch (e) {}`
   and delete the old Initiative Tracker action buttons. The plugin's settings have a Copy button
   for this line.

The toolbar icon opens the turn-order panel. If Obsidian isn't reachable, a banner at the top says so
(with a Reconnect button); full connection details and the port are at the bottom of the panel.

## Development

```
npm install
npm run build       # docs/ (extension) and dist/owlbear-bestiary-bridge/ (plugin)
npm run typecheck
npm test            # unit checks, the plugin against a fake Obsidian, and the extension against
                    # a fake Owlbear host, all in headless Chromium
```

**Releasing the plugin**: bump `version` in `package.json`, run `npm run build`, commit, then
either push a bare version tag (`git tag 0.1.2 && git push origin 0.1.2`) or create the release
on GitHub (Releases → *Draft a new release* → new tag `0.1.2` on the branch → *Publish*). The
*Release Obsidian plugin* workflow builds it and attaches `main.js`, `manifest.json` and
`styles.css`, which is what BRAT installs. Tags with a suffix (`0.2.0-beta.1`) become pre-releases. The Owlbear
extension updates separately: GitHub Pages serves whatever is in `docs/` on the Pages branch.
