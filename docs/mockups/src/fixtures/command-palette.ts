/**
 * The words of the command palette that the viewer drawings show: its tabs in
 * their order, the placeholder of the one search field on each tab, and the
 * queries that the search drawings type.
 */

/** The tabs of the palette, in their order. */
export const paletteTabs = [
  "all",
  "branches",
  "history",
  "screens",
  "actions",
] as const;

export type PaletteTab = (typeof paletteTabs)[number];

export const paletteTabLabels: Readonly<Record<PaletteTab, string>> = {
  all: "All",
  branches: "Branches",
  history: "History",
  screens: "Screens",
  actions: "Actions",
};

/**
 * The drawing of each tab, so that each tab of the strip is a link to the
 * palette open on that tab.
 */
export const paletteTabPaths: Readonly<Record<PaletteTab, string>> = {
  all: "app/viewer/menus/command-palette",
  branches: "app/viewer/menus/command-palette/branches",
  history: "app/viewer/menus/command-palette/history",
  screens: "app/viewer/menus/command-palette/screens",
  actions: "app/viewer/menus/command-palette/actions",
};

/**
 * What the empty field of each tab says it finds. A phone has no room for
 * the long words of All, so it says only "Search".
 */
export const palettePlaceholders: Readonly<Record<PaletteTab, string>> = {
  all: "Search branches, history, screens and actions",
  branches: "Search branches and pull requests",
  history: "Search history",
  screens: "Search screens",
  actions: "Search actions",
};

export const phonePlaceholders: Readonly<Record<PaletteTab, string>> = {
  ...palettePlaceholders,
  all: "Search",
};

/**
 * The text that the search drawings type. "co" finds two branches at the
 * start of a word and one inside a word, one screen and one action, and no
 * entry of History, so History's group does not show. Nothing matches
 * "refund".
 */
export const paletteQueries = {
  search: "co",
  noMatch: "refund",
  screens: "ac",
} as const;

/** How many rows each group of All shows at most. */
export const allGroupSize = 5;
