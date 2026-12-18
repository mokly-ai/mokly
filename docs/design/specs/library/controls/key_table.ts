/**
 * The keys of the Browse shell, as the key sheet lists them and the key hints
 * name them: one record for each command, in its group, with its label and
 * its chords. A chord lists its modifiers, then its key: `mod` is ⌘ on Apple
 * platforms and Ctrl elsewhere, `ctrl` the Control key, and `shift` Shift.
 */

/** One chord, such as `["mod", "K"]` or `["shift", "N"]`. */
export type KeyChord = readonly string[];

/** The platform whose key names a cap draws. */
export type KeyPlatform = "apple" | "other";

/** One command of the sheet: its label and the chords that run it. */
export interface KeyRow {
  readonly id: string;
  readonly label: string;
  readonly chords: readonly KeyChord[];
}

/** One group of the sheet, with its heading. */
export interface KeyGroup {
  readonly id: string;
  readonly title: string;
  readonly rows: readonly KeyRow[];
}

/** Keys that type no character, so the off switch leaves them on. */
const NAMED_KEYS = new Set(["Esc", "Enter", "F6", "Space"]);

/**
 * Whether a chord is a single-character key, which the off switch turns off:
 * a chord without ⌘ or Ctrl whose key types a character. Shift does not
 * change it, so Shift+N is one, and Shift+F6 is none.
 */
export function isSingleKey(chord: KeyChord): boolean {
  if (chord.includes("mod") || chord.includes("ctrl")) return false;
  return !NAMED_KEYS.has(chord.at(-1) ?? "");
}

/** The names of the modifiers in `aria-keyshortcuts`. */
const ARIA_MODIFIERS: Readonly<Record<string, string>> = {
  mod: "Meta",
  ctrl: "Control",
  shift: "Shift",
};

/**
 * A chord as `aria-keyshortcuts` names it, such as `b` or `Shift+N`: a
 * letter without a modifier in lower case, as its key value is.
 */
export function ariaShortcut(chord: KeyChord): string {
  const [key] = chord;
  if (chord.length === 1 && key !== undefined && /^[A-Z]$/.test(key))
    return key.toLowerCase();
  return chord.map((part) => ARIA_MODIFIERS[part] ?? part).join("+");
}

const GENERAL: KeyGroup = {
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

/** The standalone shell's Appearance, which an embedded viewer lacks. */
const APPEARANCE: KeyRow = {
  id: "appearance",
  label: "Appearance",
  chords: [["T"]],
};

const CANVAS: KeyGroup = {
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

const FRAMES: KeyGroup = {
  id: "frames",
  title: "Frames",
  rows: [
    { id: "mobile", label: "Mobile frames", chords: [["M"]] },
    { id: "desktop", label: "Desktop frames", chords: [["D"]] },
    { id: "schemes", label: "Light and dark", chords: [["L"]] },
    { id: "highlight", label: "Highlight components", chords: [["H"]] },
  ],
};

const PANEL: KeyGroup = {
  id: "panel",
  title: "Panel",
  rows: [
    { id: "browse", label: "Browse", chords: [["B"]] },
    { id: "inspect", label: "Inspect", chords: [["I"]] },
    { id: "changes", label: "Changes", chords: [["C"]] },
  ],
};

const CATALOGUE: KeyGroup = {
  id: "catalogue",
  title: "Catalogue",
  rows: [
    { id: "next-entry", label: "Next entry", chords: [["N"]] },
    { id: "previous-entry", label: "Previous entry", chords: [["shift", "N"]] },
    { id: "filter", label: "All or Changes", chords: [["shift", "C"]] },
  ],
};

const CHANGES: KeyGroup = {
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

/**
 * The sheet's two columns of groups in a standalone shell, whose General
 * group ends with Appearance. The columns hold about the same number of rows.
 */
export const KEY_COLUMNS: readonly (readonly KeyGroup[])[] = [
  [{ ...GENERAL, rows: [...GENERAL.rows, APPEARANCE] }, CANVAS, FRAMES],
  [PANEL, CATALOGUE, CHANGES],
];

/** Every row of the sheet by its id, for the key hint of a control. */
const ROWS = new Map(
  KEY_COLUMNS.flat()
    .flatMap((group) => group.rows)
    .map((row) => [row.id, row]),
);

/** The row of a command, which a control's key hint names. */
export function keyRow(id: string): KeyRow {
  const row = ROWS.get(id);
  if (row === undefined) throw new Error(`No key row ${id}`);
  return row;
}
