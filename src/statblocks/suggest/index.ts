import {
    EditorSuggest,
    type EditorSuggestContext,
    type EditorPosition,
    type Editor,
    type TFile,
    type EditorSuggestTriggerInfo,
    parseYaml
} from "obsidian";
import { endsInQuotes, escapeLineBreaks } from "../../shared/linebreaks";
import type StatBlockPlugin from "src/main";
import { fieldDefault, fillDefault } from "../../shared/fields";
import { ABILITIES, SKILLS } from "../../shared/proficiency";
import { Bestiary } from "src/bestiary/bestiary";
enum SuggestContext {
    Layout,
    Creature,
    Property,
    Bool,
    /** What it's proficient in. */
    Proficiency,
    None
}
const STANDARD_FIELDS = [
    "creature",
    "name",
    "bestiary",
    "environment",
    "layout",
    "source",
    "dice",
    "render",
    "columns",
    "forceColumns",
    "columnWidth",
    "columnHeight",
    "extends"
];

export class StatblockSuggester extends EditorSuggest<string> {
    private _context: SuggestContext = SuggestContext.None;
    private _keys: string[];
    private _choices: string[] = [];
    private _layout: string;
    private _fields: Map<string, string | undefined> = new Map();
    private _creature: Record<string, unknown> = {};
    constructor(public plugin: StatBlockPlugin) {
        super(plugin.app);
    }
    getSuggestions(ctx: EditorSuggestContext) {
        let suggestions: string[] = [];
        switch (this._context) {
            case SuggestContext.Bool: {
                suggestions = ["true", "false"];
                break;
            }
            case SuggestContext.Creature: {
                suggestions = this.plugin.api.getBestiaryNames();
                break;
            }
            case SuggestContext.Proficiency: {
                suggestions = this._choices;
                break;
            }
            case SuggestContext.Layout: {
                suggestions = this.plugin.manager.getSortedLayoutNames();
                break;
            }
            case SuggestContext.Property: {
                this._fields = this.plugin.manager.getFields(
                    this.plugin.manager.getLayoutOrDefault(this._layout)
                );
                suggestions = [
                    ...new Set([
                        ...STANDARD_FIELDS,
                        ...this._fields.keys(),
                        ...Object.keys(this.plugin.settings.fieldDefaults)
                    ])
                ].filter((k) => !this._keys.includes(k));
                break;
            }
            case SuggestContext.None:
            default: {
                return [];
            }
        }

        return !ctx.query?.length
            ? suggestions
            : suggestions.filter((p) =>
                  p.toLowerCase().contains(ctx.query.toLowerCase())
              );
    }
    renderSuggestion(text: string, el: HTMLElement) {
        el.createSpan({ text });
    }
    selectSuggestion(value: string, evt: MouseEvent | KeyboardEvent): void {
        if (!this.context) return;
        const { editor, start, end } = this.context;
        const [exists] =
            (this._context !== SuggestContext.Proficiency &&
                editor.getLine(end.line).slice(end.ch).match(/^\] ?/)) || [""];
        const insert =
            this._context === SuggestContext.Property
                ? fillDefault(
                      fieldDefault(
                          value,
                          this.plugin.settings.fieldDefaults,
                          this._fields.get(value)
                      ),
                      this._creature
                  )
                : { text: value, line: 0, ch: value.length };
        editor.replaceRange(
            insert.text,
            start,
            { ...end, ch: end.ch + exists.length },
            "statblocks"
        );
        editor.setCursor(
            start.line + insert.line,
            insert.line ? insert.ch : start.ch + insert.ch
        );

        this.close();
    }
    onTrigger(
        cursor: EditorPosition,
        editor: Editor,
        file: TFile
    ): EditorSuggestTriggerInfo {
        const range = editor.getRange({ line: 0, ch: 0 }, cursor);

        if (range.indexOf("```statblock\n") === -1) return null;

        const split = range.split("\n");

        let inStatblock = false,
            start: number;
        for (let i = split.length - 1; i >= 0; i--) {
            let line = split[i];
            if (/^\`\`\`$/.test(line)) return null;
            if (/^\`\`\`statblock/.test(line)) {
                inStatblock = true;
                start = i;
                break;
            }
        }
        if (!inStatblock) return;

        const line = editor.getLine(cursor.line);
        //not inside the bracket
        this._context = SuggestContext.None;
        // On a further line of quoted text, words aren't fields.
        if (endsInQuotes(split.slice(start + 1, -1).join("\n"))) return null;
        if (/^name/.test(line)) return null;
        if (/^(dice|render)/.test(line)) {
            this._context = SuggestContext.Bool;
            const match = line.match(/^(dice|render):\s?(.*)\n?/);
            if (!match) return null;
            const [_, param, query] = match;

            if (query === "true" || query === "false") {
                return null;
            }
            return {
                end: cursor,
                start: {
                    ch: param.length + 2,
                    line: cursor.line
                },
                query
            };
        }
        const proficiency =
            /^(saves|skillprof)\+?:(.*[[,]|\s)\s*([^[\],]*)$/.exec(
                line.slice(0, cursor.ch)
            );
        if (proficiency) {
            const [, field, , query] = proficiency;
            const all =
                field === "saves"
                    ? [...ABILITIES.map((ability) => ability.slice(0, 3)), "all+1"]
                    : SKILLS.flatMap((skill) => [skill, `${skill} x2`]);
            if (all.includes(query.toLowerCase())) return null;
            const taken = line
                .slice(line.indexOf(":") + 1)
                .split(/[[\],]/)
                .map((name) =>
                    name.replace(/(\s*x2)?(\s*[+-]\s*\d+)?\s*$/, "").trim()
                );
            this._context = SuggestContext.Proficiency;
            this._choices = all.filter(
                (name) => !taken.includes(name.replace(/ x2$|\+1$/, ""))
            );
            return {
                end: cursor,
                start: { ch: cursor.ch - query.length, line: cursor.line },
                query
            };
        }
        if (/^(monster|creature|extends):/.test(line)) {
            this._context = SuggestContext.Creature;
            const match = line.match(/^(monster|creature|extends):\s?(.*)\n?/);
            if (!match) return null;
            const [_, param, query] = match;

            if (
                Bestiary.getBestiaryNames().find(
                    (p) => p.toLowerCase() == query.toLowerCase()
                )
            ) {
                return null;
            }
            return {
                end: cursor,
                start: {
                    ch: param.length + 2,
                    line: cursor.line
                },
                query
            };
        }
        if (/^(layout):/m.test(line)) {
            this._context = SuggestContext.Layout;

            const match = line.match(/^(layout):\s?(.*)\n?/);
            if (!match) return null;

            const [_, param, query] = match;

            if (
                this.plugin.manager
                    .getAllLayouts()
                    .find((p) => p.name.toLowerCase() == query.toLowerCase())
            ) {
                return null;
            }
            const matchData = {
                end: cursor,
                start: {
                    ch: param.length + 2,
                    line: cursor.line
                },
                query
            };
            return matchData;
        }

        /**
         * get all the keys in the encounter block
         * only do this if not already in layout/creature suggester
         */
        try {
            let doc = editor.getValue().split("\n");
            // just remove the current line to prevent yaml parsing issues
            doc.splice(cursor.line, 1);
            doc = doc.slice(start + 1);
            let end = doc.findIndex((l) => /^```$/.test(l));
            if (end < 0) end = doc.length;

            //get existing property keys.
            //also get layout (if available);

            const obj = parseYaml(
                escapeLineBreaks(doc.slice(0, end).join("\n"))
            );
            this._keys = Object.keys(obj);
            this._creature = obj;

            this._layout =
                obj.layout ?? this.plugin.manager.getDefaultLayout().name;
        } catch (e) {
            this._keys = [];
            this._creature = {};
        }
        if (!this._keys) this._keys = [];

        this._context = SuggestContext.Property;

        return {
            end: cursor,
            start: {
                ch: 0,
                line: cursor.line
            },
            query: line
        };
    }
}
