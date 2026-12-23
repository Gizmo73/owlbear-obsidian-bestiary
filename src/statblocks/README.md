# Fantasy Statblocks

From [javalent/fantasy-statblocks](https://github.com/javalent/fantasy-statblocks) 4.10.3, MIT licensed
(see `LICENSE`; `licenses/` covers the game content). `src/...` imports here mean this folder.

Not checked by the project's `tsc` (it never passed a type check); `src/plugin/types` describes what the
bridge uses. Main differences from the original:

- `main.ts` is a component of the bridge plugin, which registers its commands and stores its settings.
- Layouts keep unique IDs, copies keep their colours, deleting removes only that layout, and any
  character works in a layout's name.
- The Creature pane refreshes its search as creatures change and keeps its place when the plugin reloads.
- Line breaks inside quotes in a code block are line breaks (YAML makes them spaces).
- Built-in layouts are only listed when added, edited or the default; `layout:` finds all of them.
- Searching in the Creature pane first saves open creature notes, so new creatures are found right away.
- Notes moved into a bestiary folder are read straight away.
- Renaming a creature in a note removes its old name from the bestiary.
- The parser workers no longer each bundle CodeMirror.
