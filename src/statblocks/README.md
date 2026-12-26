# Fantasy Statblocks

From [javalent/fantasy-statblocks](https://github.com/javalent/fantasy-statblocks) 4.10.3, MIT licensed
(see `LICENSE`; `licenses/` covers the game content). `src/...` imports here mean this folder. It has a
`tsconfig.json` of its own; `src/plugin/types` describes what the bridge uses of it.

Main differences from the original:

- `main.ts` is a component of the bridge plugin, which registers its commands and stores its settings.
- The importers, the SRD creatures, the layouts for games other than D&D 5e and the original layout editor are gone. The new editor is
  `src/plugin/layout-editor.ts`, through `editing.ts`.
- Layouts have unique IDs and are backed up. The built-in one is only listed when added, edited or the default.
- The bestiary follows notes as they're added, renamed, moved or typed in. Every statblock in a note is a creature; of several with one name, one is used.
- Line breaks inside quotes in a code block are line breaks (YAML makes them spaces).
- A code block that can't be read says which line is wrong and why (`shared/problems.ts`).
- Field suggestions cover everything the layout uses, and add a default text (`shared/fields.ts`).
- There's an "Ability Table" block, and layouts can set spacing and line height.
