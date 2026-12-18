/**
 * The key sheet of the cloud viewer: the keys of the embedded Browse shell,
 * which has no Appearance key because the cloud sets the theme, and then
 * the cloud's own host keys in their own group. A chord lists its modifiers,
 * then its key: `mod` is ⌘, `ctrl` the Control key and `shift` Shift, as an
 * Apple platform draws them.
 */

/** One chord, such as `["mod", "K"]` or `["shift", "N"]`. */
export type ViewerKeyChord = readonly string[];

/** One command of the sheet: its label and the chords that run it. */
export interface ViewerKeyRow {
  readonly id: string;
  readonly label: string;
  readonly chords: readonly ViewerKeyChord[];
}

/** One group of the sheet, with its heading. */
export interface ViewerKeyGroup {
  readonly id: string;
  readonly title: string;
  readonly rows: readonly ViewerKeyRow[];
}

const general: ViewerKeyGroup = {
  id: "general",
  title: "General",
  rows: [
    { id: "search", label: "Search", chords: [["mod", "K"], ["/"]] },
    {
      id: "keys",
      label: "Keyboard shortcuts",
      chords: [["?"], ["ctrl", "shift", "?"]],
    },
    { id: "next-pane", label: "Next pane", chords: [["F6"]] },
    { id: "previous-pane", label: "Previous pane", chords: [["shift", "F6"]] },
  ],
};

const canvas: ViewerKeyGroup = {
  id: "canvas",
  title: "Canvas",
  rows: [
    { id: "zoom-in", label: "Zoom in", chords: [["+"]] },
    { id: "zoom-out", label: "Zoom out", chords: [["−"]] },
    { id: "actual-size", label: "Zoom to 100%", chords: [["shift", "0"]] },
    { id: "fit", label: "Fit", chords: [["shift", "1"]] },
    {
      id: "zoom-selection",
      label: "Zoom to selection",
      chords: [["shift", "2"]],
    },
    { id: "pan", label: "Hold and drag to pan", chords: [["Space"]] },
    { id: "parent", label: "Select parent or deselect", chords: [["Esc"]] },
    { id: "child", label: "Select first child", chords: [["Enter"]] },
  ],
};

const frames: ViewerKeyGroup = {
  id: "frames",
  title: "Frames",
  rows: [
    { id: "mobile", label: "Mobile frames", chords: [["M"]] },
    { id: "desktop", label: "Desktop frames", chords: [["D"]] },
    { id: "schemes", label: "Light and dark", chords: [["L"]] },
    { id: "highlight", label: "Highlight components", chords: [["H"]] },
  ],
};

const panel: ViewerKeyGroup = {
  id: "panel",
  title: "Panel",
  rows: [
    { id: "browse", label: "Browse", chords: [["B"]] },
    { id: "inspect", label: "Inspect", chords: [["I"]] },
    { id: "changes", label: "Changes", chords: [["C"]] },
  ],
};

const catalogue: ViewerKeyGroup = {
  id: "catalogue",
  title: "Catalogue",
  rows: [
    { id: "next-entry", label: "Next entry", chords: [["N"]] },
    { id: "previous-entry", label: "Previous entry", chords: [["shift", "N"]] },
    { id: "filter", label: "All or Changes", chords: [["shift", "C"]] },
  ],
};

const changes: ViewerKeyGroup = {
  id: "changes",
  title: "Changes",
  rows: [
    { id: "current", label: "Current", chords: [["1"]] },
    { id: "side-by-side", label: "Side by side", chords: [["2"]] },
    { id: "overlay", label: "Overlay", chords: [["3"]] },
    { id: "difference", label: "Difference", chords: [["4"]] },
    { id: "swipe", label: "Swipe", chords: [["5"]] },
    { id: "next-change", label: "Next change", chords: [["N"]] },
    {
      id: "previous-change",
      label: "Previous change",
      chords: [["shift", "N"]],
    },
    { id: "scroll", label: "Scroll together", chords: [["S"]] },
    { id: "refresh", label: "Refresh comparison", chords: [["R"]] },
  ],
};

/** The cloud's host keys, which the app gives the viewer. */
const project: ViewerKeyGroup = {
  id: "project",
  title: "Project",
  rows: [
    { id: "agent", label: "Agent", chords: [["A"]] },
    { id: "branch", label: "Switch branch", chords: [["shift", "B"]] },
    { id: "history", label: "History", chords: [["shift", "H"]] },
  ],
};

/**
 * The sheet's two columns of groups: the shell's groups, with the host group
 * last. The columns hold about the same number of rows.
 */
export const viewerKeyColumns: readonly (readonly ViewerKeyGroup[])[] = [
  [general, canvas, frames],
  [panel, catalogue, changes, project],
];
