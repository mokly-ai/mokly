/**
 * The keyboard artboards of the Canvas viewer family: the key sheet with its
 * switch on and off, and the key hints of the zoom pill, the right panel's
 * tabs and the Keyboard shortcuts button. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `key`, so no key of another state kind replaces one.
 */
export const KEY_PAGES = {
  keySheet: "design/canvas/keys/sheet",
  keySheetOff: "design/canvas/keys/sheet/off",
  keyHints: "design/canvas/keys/hints",
  keyHintsZoomOut: "design/canvas/keys/hints/zoom-out",
  keyHintsActualSize: "design/canvas/keys/hints/actual-size",
  keyHintsFit: "design/canvas/keys/hints/fit",
  keyHintsBrowse: "design/canvas/keys/hints/browse",
  keyHintsInspect: "design/canvas/keys/hints/inspect",
  keyHintsChanges: "design/canvas/keys/hints/changes",
  keyHintsButton: "design/canvas/keys/hints/button",
} as const;

export type KeyDestination = (typeof KEY_PAGES)[keyof typeof KEY_PAGES];
