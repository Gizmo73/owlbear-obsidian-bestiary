export const CSSProperties = [
    // Basic Info
    "primaryColor",
    "ruleColor",
    "backgroundColor",
    "borderSize",
    "borderColor",

    // Bar
    "barColor",
    "barBorderSize",
    "barBorderColor",

    // Image
    "imageWidth",
    "imageHeight",
    "imageBorderSize",
    "imageBorderColor",

    // Box Shadow
    "boxShadowColor",
    "boxShadowXOffset",
    "boxShadowYOffset",
    "boxShadowBlur",

    // Basic Font
    "fontColor",
    "fontWeight",
    "contentFont",
    "contentFontSize",

    // Headings
    "headingFont",
    "headingFontColor",
    "headingFontSize",
    "headingFontVariant",
    "headingFontWeight",

    // Properties
    "propertyFont",
    "propertyFontColor",
    "propertyFontVariant",
    "propertyFontSize",
    "propertyFontWeight",
    "propertyNameFont",
    "propertyNameFontVariant",
    "propertyNameFontSize",
    "propertyNameFontColor",
    "propertyNameFontWeight",

    // Section Headings
    "sectionHeadingBorderSize",
    "sectionHeadingBorderColor",
    "sectionHeadingFont",
    "sectionHeadingFontColor",
    "sectionHeadingFontSize",
    "sectionHeadingFontVariant",
    "sectionHeadingFontWeight",

    // Subheadings
    "subheadingFont",
    "subheadingFontColor",
    "subheadingFontSize",
    "subheadingFontStyle",
    "subheadingFontWeight",

    // Traits
    "traitsFont",
    "traitsFontColor",
    "traitsFontSize",
    "traitsFontWeight",
    "traitsFontStyle",
    "traitsNameFont",
    "traitsNameFontColor",
    "traitsNameFontSize",
    "traitsNameFontWeight",
    "traitsNameFontStyle",

    // Spacing (only written to the stylesheet when a layout sets it)
    "blockSpacing",
    "ruleSpacing",
    "sectionHeadingSpaceAbove",
    "sectionHeadingSpaceBelow",
    "contentPadding",
    "propertyLineHeight",
    "contentLineHeight"
] as const;
export type CSSProperties = (typeof CSSProperties)[number];
export type LayoutCSSProperties = Record<
    (typeof CSSProperties)[number],
    string | null
> & {
    [ThemeMode.Dark]?: Partial<
        Record<(typeof CSSProperties)[number], string | null>
    >;
    [ThemeMode.Light]?: Partial<
        Record<(typeof CSSProperties)[number], string | null>
    >;
};

export const DefaultLayoutCSSProperties: Partial<LayoutCSSProperties> = {
    primaryColor: "#7a200d",
    ruleColor: "#922610",
    backgroundColor: "#fdf1dc",
    borderSize: "1px",
    borderColor: "#ddd",
    barColor: "#e69a28",
    barBorderSize: "1px",
    barBorderColor: "#000",
    imageWidth: "75px",
    imageHeight: "75px",
    imageBorderSize: "2px",
    imageBorderColor: "primaryColor",
    boxShadowColor: "#ddd",
    boxShadowXOffset: "0",
    boxShadowYOffset: "0",
    boxShadowBlur: "1.5em",
    fontColor: "primaryColor",
    fontWeight: "700",
    contentFont: `"Noto Sans", "Myriad Pro", Calibri, Helvetica, Arial, sans-serif`,
    contentFontSize: "14px",
    headingFont: `"Libre Baskerville", "Lora", "Calisto MT", "Bookman Old Style", Bookman, "Goudy Old Style", Garamond, "Hoefler Text", "Bitstream Charter", Georgia, serif`,
    headingFontColor: "fontColor",
    headingFontSize: "23px",
    headingFontVariant: "small-caps",
    headingFontWeight: "fontWeight",
    sectionHeadingBorderSize: "1px",
    sectionHeadingBorderColor: "primaryColor",
    sectionHeadingFont: null,
    sectionHeadingFontColor: "fontColor",
    sectionHeadingFontSize: "21px",
    sectionHeadingFontVariant: "small-caps",
    sectionHeadingFontWeight: "normal",
    subheadingFont: "contentFont",
    subheadingFontColor: "fontColor",
    subheadingFontSize: "12px",
    subheadingFontStyle: "italic",
    subheadingFontWeight: "normal",
    propertyFont: "contentFont",
    propertyFontColor: "fontColor",
    propertyFontVariant: "normal",
    propertyFontSize: "contentFontSize",
    propertyFontWeight: null,
    propertyNameFont: "contentFont",
    propertyNameFontColor: "fontColor",
    propertyNameFontWeight: null,
    propertyNameFontVariant: null,
    propertyNameFontSize: "contentFontSize",
    traitsFont: "contentFont",
    traitsFontColor: "fontColor",
    traitsFontSize: "contentFontSize",
    traitsFontWeight: null,
    traitsFontStyle: null,
    traitsNameFont: "contentFont",
    traitsNameFontColor: "fontColor",
    traitsNameFontSize: "contentFontSize",
    traitsNameFontWeight: "bold",
    traitsNameFontStyle: "italic"
};

export const ThemeMode = {
    Light: "moonstone",
    Dark: "obsidian"
} as const;
export type ThemeMode = (typeof ThemeMode)[keyof typeof ThemeMode];
