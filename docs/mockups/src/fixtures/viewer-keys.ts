/**
 * The key sheet of the cloud viewer, as the groups of `@mokly/ui/key-sheet`:
 * the keys of the embedded Browse shell, which has no Appearance key because
 * the cloud sets the theme, and then the cloud's own host keys in their own
 * group. Each key is a key name of the package: `Mod+`, `Ctrl+` and `Shift+`,
 * then one key, such as `Mod+k` or `Shift+n`.
 */

import type { KeySheetGroup } from "@mokly/ui/key-sheet";

const general: KeySheetGroup = {
  id: "general",
  title: "General",
  rows: [
    { id: "search", label: "Search", keys: ["Mod+k", "/"] },
    {
      id: "keys",
      label: "Keyboard shortcuts",
      keys: ["?", "Ctrl+Shift+?"],
    },
    { id: "next-pane", label: "Next pane", keys: ["F6"] },
    { id: "previous-pane", label: "Previous pane", keys: ["Shift+F6"] },
  ],
};

const canvas: KeySheetGroup = {
  id: "canvas",
  title: "Canvas",
  rows: [
    { id: "zoom-in", label: "Zoom in", keys: ["+"] },
    { id: "zoom-out", label: "Zoom out", keys: ["-"] },
    { id: "actual-size", label: "Zoom to 100%", keys: ["Shift+0"] },
    { id: "fit", label: "Fit", keys: ["Shift+1"] },
    { id: "zoom-selection", label: "Zoom to selection", keys: ["Shift+2"] },
    { id: "pan", label: "Hold and drag to pan", keys: ["Space"] },
    { id: "parent", label: "Select parent or deselect", keys: ["Escape"] },
    { id: "child", label: "Select first child", keys: ["Enter"] },
  ],
};

const frames: KeySheetGroup = {
  id: "frames",
  title: "Frames",
  rows: [
    { id: "mobile", label: "Mobile frames", keys: ["m"] },
    { id: "desktop", label: "Desktop frames", keys: ["d"] },
    { id: "schemes", label: "Light and dark", keys: ["l"] },
    { id: "highlight", label: "Highlight components", keys: ["h"] },
  ],
};

const panel: KeySheetGroup = {
  id: "panel",
  title: "Panel",
  rows: [
    { id: "browse", label: "Browse", keys: ["b"] },
    { id: "inspect", label: "Inspect", keys: ["i"] },
    { id: "changes", label: "Changes", keys: ["g"] },
  ],
};

const catalogue: KeySheetGroup = {
  id: "catalogue",
  title: "Catalogue",
  rows: [
    { id: "next-entry", label: "Next entry", keys: ["n"] },
    { id: "previous-entry", label: "Previous entry", keys: ["Shift+n"] },
    { id: "filter", label: "All or Changes", keys: ["Shift+c"] },
  ],
};

const changes: KeySheetGroup = {
  id: "changes",
  title: "Changes",
  rows: [
    { id: "current", label: "Current", keys: ["1"] },
    { id: "side-by-side", label: "Side by side", keys: ["2"] },
    { id: "overlay", label: "Overlay", keys: ["3"] },
    { id: "difference", label: "Difference", keys: ["4"] },
    { id: "swipe", label: "Swipe", keys: ["5"] },
    { id: "next-change", label: "Next change", keys: ["n"] },
    { id: "previous-change", label: "Previous change", keys: ["Shift+n"] },
    { id: "scroll", label: "Scroll together", keys: ["s"] },
    { id: "refresh", label: "Refresh comparison", keys: ["r"] },
  ],
};

/** The keys of the embedded shell, in the shell's order. */
export const viewerKeyGroups: readonly KeySheetGroup[] = [
  general,
  canvas,
  frames,
  panel,
  catalogue,
  changes,
];

/** The cloud's host keys, which the app gives the viewer's sheet. */
export const viewerHostKeyGroups: readonly KeySheetGroup[] = [
  {
    id: "project",
    title: "Project",
    rows: [
      { id: "comments", label: "Comments", keys: ["c"] },
      { id: "agent", label: "Agent", keys: ["a"] },
      { id: "branch", label: "Switch branch", keys: ["Shift+b"] },
      { id: "project", label: "Switch project", keys: ["Shift+p"] },
      { id: "history", label: "History", keys: ["Shift+h"] },
    ],
  },
];
