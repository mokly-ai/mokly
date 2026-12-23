/**
 * The keyboard artboards of the Canvas viewer family: the key sheet with its
 * switch on and off, and the key hints of the zoom pill, the right panel's
 * tabs and the Keyboard shortcuts button. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `key`, so no key of another state kind replaces one.
 */
export const KEY_PAGES = {
  keySheet: "app/viewer/keys/sheet",
  keySheetOff: "app/viewer/keys/sheet/off",
  keyHints: "app/viewer/keys/hints",
  keyHintsZoomOut: "app/viewer/keys/hints/zoom-out",
  keyHintsActualSize: "app/viewer/keys/hints/actual-size",
  keyHintsFit: "app/viewer/keys/hints/fit",
  keyHintsBrowse: "app/viewer/keys/hints/browse",
  keyHintsInspect: "app/viewer/keys/hints/inspect",
  keyHintsChanges: "app/viewer/keys/hints/changes",
  keyHintsButton: "app/viewer/keys/hints/button",
} as const;

export type KeyDestination = (typeof KEY_PAGES)[keyof typeof KEY_PAGES];
