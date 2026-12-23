import { mockLink } from "@mokly/mokly";

import {
  KeySheet,
  type KeySheetGroup,
} from "../../../../../packages/ui/src/key-sheet/key-sheet.js";

import type { KeySheetProps } from "./key-sheet.js";
import { KEY_COLUMNS, keyName } from "./key_table.js";

/** The sheet's groups, in its order, with each chord as its key name. */
const GROUPS: readonly KeySheetGroup[] = KEY_COLUMNS.flat().map((group) => ({
  id: group.id,
  title: group.title,
  rows: group.rows.map((row) => ({
    id: row.id,
    label: row.label,
    keys: row.chords.map(keyName),
  })),
}));

/**
 * The shipped key sheet: every key of the shell by group, in two columns
 * that become one on a narrow sheet, with its head of the title and Close,
 * and the Single-key shortcuts switch on its own row. The switch is a native
 * switch that starts in the stored state; while it is off, each
 * single-character key dims, and ⌘, Ctrl, Escape, Enter, F6 and Space stay
 * on. A static artboard runs no script, so Close links to the artboard
 * without the sheet, and a Close without one is a picture.
 */
export function KeySheetView({
  closeDestination,
  platform,
  singleKeys,
}: KeySheetProps) {
  return (
    <KeySheet
      closeHref={
        closeDestination === undefined ? undefined : mockLink(closeDestination)
      }
      groups={GROUPS}
      platform={platform}
      singleKeys={singleKeys}
    />
  );
}
