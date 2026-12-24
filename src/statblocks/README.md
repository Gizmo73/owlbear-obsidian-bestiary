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
- The importers and the SRD creatures are gone.
- A code block that can't be read says which line is wrong and why (`shared/problems.ts`); one with only
  the template's values shows a short message, and isn't in the bestiary until it has a name.
- Field suggestions cover everything the layout uses, scripts and conditions included, and add a default
  (`shared/fields.ts`), which can be changed in settings.
- "Ability Table" block: modifiers and saves, with its own colours and sizes. Scripts that drew one are
  converted when the plugin loads.
- The layout editor is new (`src/plugin/layout-editor.ts`, through `editing.ts`). With `editing` set, the
  renderer draws each block as one element with its ID. The original editor is still there for the rest.
- Layouts can set spacing and line height as well (`cssProperties`, with the original's values if they don't).
- *Subheading font* works; the original read the wrong variable.
- Statblocks on screen are drawn again when their layout is saved.
- Empty spell levels and traits without a name or text aren't shown.
