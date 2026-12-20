/**
 * The key table as the key sheet and the key hints show it: the sheet's
 * groups in their order, each command's row with its listed keys, and the
 * key names of the commands that a control names in its hint.
 */

import type { KeyPlatform } from "@mokly/ui/key-cap";
import type { KeySheetGroup } from "@mokly/ui/key-sheet";
import type { KeyHints } from "@mokly/ui/key-tooltip";

import {
  SHELL_KEY_COMMANDS,
  type ShellKeyGroup,
  type ShellKeyId,
} from "./shell_key_table.js";

/** The groups of the sheet, in its order. */
const GROUPS: readonly ShellKeyGroup[] = [
  "General",
  "Canvas",
  "Frames",
  "Panel",
  "Catalogue",
  "Changes",
];

/**
 * The place of each command in the sheet, in the order of the key table of
 * the shell keys contract. The table itself keeps the order in which a
 * keydown matches its commands, such as Shift+0 before `=`.
 */
const SHEET_PLACE: Readonly<Record<ShellKeyId, number>> = {
  search: 0,
  keySheet: 1,
  nextPane: 2,
  previousPane: 3,
  appearance: 4,
  "zoom-in": 5,
  "zoom-out": 6,
  "actual-size": 7,
  fit: 8,
  zoomToSelection: 9,
  holdHand: 10,
  escape: 11,
  firstChild: 12,
  mobileFrames: 13,
  desktopFrames: 14,
  schemes: 15,
  highlight: 16,
  browse: 17,
  inspect: 18,
  changes: 19,
  nextEntry: 20,
  previousEntry: 21,
  filter: 22,
  "compare-current": 23,
  "compare-side": 24,
  "compare-overlay": 25,
  "compare-difference": 26,
  "compare-swipe": 27,
  nextChange: 28,
  previousChange: 29,
  scrollTogether: 30,
  refresh: 31,
};

/** The commands that only a standalone shell has. */
const STANDALONE_ONLY: ReadonlySet<ShellKeyId> = new Set(["appearance"]);

/**
 * The groups of the key sheet of a shell: each command of the table that the
 * shell has, in the sheet's order, with the keys that the sheet lists. An
 * embedded viewer has no Appearance key, because its host sets its theme.
 */
export function shellKeySheetGroups(
  standalone: boolean,
): readonly KeySheetGroup[] {
  const commands = SHELL_KEY_COMMANDS.filter(
    ({ id }) => standalone || !STANDALONE_ONLY.has(id),
  ).sort((a, b) => SHEET_PLACE[a.id] - SHEET_PLACE[b.id]);
  return GROUPS.map((title) => ({
    id: title.toLowerCase(),
    title,
    rows: commands
      .filter(({ group }) => group === title)
      .map(({ id, keys, label }) => ({
        id,
        label,
        keys: keys.filter(({ unlisted }) => !unlisted).map(({ name }) => name),
      })),
  }));
}

/** The key names of a command, in the table's order. */
function commandKeys(id: ShellKeyId): readonly string[] {
  return (
    SHELL_KEY_COMMANDS.find((command) => command.id === id)?.keys.map(
      ({ name }) => name,
    ) ?? []
  );
}

/**
 * The key hints of a part's controls: for each control, the key names of the
 * command that it runs, with the platform and the off switch's state.
 */
export function shellKeyHints<Control extends string>(
  controls: Readonly<Record<Control, ShellKeyId>>,
  platform: KeyPlatform,
  singleKeys: boolean,
): KeyHints<Control> {
  const keys: Partial<Record<Control, readonly string[]>> = {};
  for (const control in controls)
    keys[control] = commandKeys(controls[control]);
  return { keys, platform, singleKeys };
}
