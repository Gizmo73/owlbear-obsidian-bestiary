# Owlbear ↔ Obsidian Bestiary

Run combat in [Owlbear Rodeo](https://www.owlbear.rodeo) with the creatures in your Obsidian vault.

- **Owlbear Bestiary Bridge**, an Obsidian plugin: draws `statblock` and `encounter` code blocks, and
  shares your bestiary, parties and encounters with Owlbear.
- **Obsidian Bestiary**, an Owlbear extension: links tokens to those creatures and runs the fight.

They talk over a local connection (`127.0.0.1`, port 27190), so Owlbear has to be open on the same
computer, such as in Obsidian's web viewer. Statblocks work on mobile too.

## Install

1. **Plugin**: with [BRAT](https://github.com/TfTHacker/obsidian42-brat), *Add beta plugin* →
   `Gizmo73/owlbear-obsidian-bestiary`, then enable it. By hand: put `main.js`, `manifest.json` and
   `styles.css` from the latest release in `<vault>/.obsidian/plugins/owlbear-bestiary-bridge/`.
2. **Extension**: in Owlbear, Profile → Extensions → *Add Custom Extension* →
   `https://gizmo73.github.io/owlbear-obsidian-bestiary/manifest.json`, then enable it in your room.
3. **Add to Owlbear button** (optional): give a Button element in your layout this script:
   `try { OwlbearBridge.addToOwlbear(monster); } catch (e) {}`

**Coming from Fantasy Statblocks or Initiative Tracker?** Layouts, settings, saved creatures, players,
parties and encounters are copied on the first run. Then disable the old plugins and restart Obsidian.
Their own files aren't touched.

## In Owlbear

**Tokens**: right-click → *Statblock & HP* to link one or more to a creature or party member. Type `7`
for damage, `+5` to heal, `=20` to set or `max 30`. Selecting a token opens its statblock in Obsidian.
Several of a creature are numbered, and only you see HP.

**Turn order**: click the toolbar icon.

- *Map* runs the fight with the tokens on the map; *Theatre* runs one from a list, without tokens.
  Crossed swords on a tab mean its fight hasn't been ended.
- *Insert party* and *Insert* on an encounter place linked tokens. Monsters arrive hidden and join the
  fight when you reveal them.
- Each character and creature shows its token image in the panel: click to choose, change or clear it. It's
  remembered in your vault. *Pick several* gives each image to whoever its file is named after, and lets you
  hand out the rest. Images are optional: without one you get a plain token, which takes the image when you choose it.
- *Roll* gives each kind of creature one shared roll. Type the players' own.
- On a row: the eye holds it back, the skull marks it downed, the bin removes it, and ⋯ has the rest,
  such as acting twice a round. *+ Lair* adds a lair action at 20.
- In *Theatre*, creatures go by their own name, numbered when there are several. ⋯ renames one, and
  until the fight starts the rest are counted again.
- Players see names and whose turn it is once the fight starts, never HP.
- Drag the panel's right edge to widen it. It opens at that width next time; double-click the edge to reset it.

If Obsidian disconnects, everything but opening statblocks and saving to your vault keeps working.

## In Obsidian

- **Bestiary**: turn on *Automatically Parse Frontmatter for Creatures* in Settings → Statblocks. Every
  `statblock` block with a name is then a creature of its own, however many a note has. Of several with the same
  name only one is used: from a note with `statblock: inline` first. `statblock: no`, or leaving it empty, keeps
  a note out.
- **Statblocks**: the command *Add statblock at cursor* shows a creature from your bestiary, or starts a blank one.
- **Encounters**: `encounter` blocks use Initiative Tracker's syntax (`- 5: Gargoyle`) and have a *Send
  to Owlbear* button. Fill in *Encounter budgets* in the settings, from a book that adds up CRs, to show how hard
  each one is for a party. *Edit* opens the encounter builder: search and count creatures, or press *Suggest* to
  fill the rest of the budget with ones that go with those picked, or for a random encounter with none picked. It
  goes by shared words in names and types, then type and environment, all read from the statblocks. NPCs are never
  suggested: those whose note has the tag `NPC` or `Deity` (or others you set), and any statblock with `npc: true`. *Parties* in the settings has each
  character's level, read from the `class` property of their note (`Rogue 4/Paladin 5`, tagged `Character`)
  unless you type one;
  a block goes by the average of who's there (`absent: [Ann]`). The commands *New
  encounter at cursor* and *Edit encounter under cursor* open it too.
- **Writing statblocks**: type a field's name, with or without its colon, to add it with default text.
  A field that's there but empty is filled in where it is. Shift+Enter inside quotes is a
  line break. Mistakes are shown in the note, with their line.
- **Layout editor** (desktop): Settings → Statblocks → the pencil beside a layout. Click an element to
  change, move or style it; nothing changes in your notes until you save.
- **Bestiary view**: in a Base, choose *Bestiary* as the view's layout. It sorts and filters by what's in the
  statblocks (needs Obsidian 1.10). To pick its notes, filter on `statblock` is `inline`, or on a
  folder for notes without that property.
- **Statblock button**: a `statblock-button` code block shows whether its note uses a statblock, with a button to
  change that. *Use statblock* sets `statblock: inline` and makes a plain code block with a creature in it a
  statblock; *Exclude* sets `statblock: no`. Text in the block replaces the first label.
- **Saves and skills**: list what a creature is proficient in, `saves: [dex, con]` and
  `skillprof: [perception, stealth x2]` (`x2` is expertise). The bonuses follow its CR and stats.
  `dex+1` adds a point, `all+1` adds one to every save, and a number is used as it is: `- dex: 9`.
- **Layout backups**: kept in `Statblock Backups` in your vault; restore them from the settings.

## Development

```
npm install
npm run build       # docs/ (extension) and dist/ (plugin)
npm run typecheck
npm test            # needs a build first; runs in headless Chromium
```

| Folder | |
| --- | --- |
| `src/extension` | Owlbear extension, published from `docs/` by GitHub Pages: commit `docs/` with your change |
| `src/plugin` | Obsidian plugin |
| `src/shared` | Used by both; no Obsidian or Owlbear imports |
| `src/statblocks` | [Fantasy Statblocks](https://github.com/javalent/fantasy-statblocks) 4.10.3 (MIT), adapted: see its README |

To release, run `npm version 1.2.3 --no-git-tag-version` and `npm run build`, commit, then publish a GitHub
release with that number as its tag. A workflow attaches the files BRAT installs.
