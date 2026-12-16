import { Button } from "@firna/ui/button";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useCallback, useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import { icons } from "../components/icons";
import { useCompact } from "../layout/viewport";

import { SheetMenu } from "./sheet-menu";

/** One of a row's own actions. */
export interface RowMenuEntry {
  id: string;
  label: string;
  /** Destructive, so the row takes the package's danger ink. */
  danger?: boolean;
  onPress: () => void;
  testID?: string;
}

/**
 * A row's own actions behind one three-dot trigger, named for the row, so a
 * list of rows carries one control each rather than a line of competing
 * buttons. The menu is a `SheetMenu`: a popover below the trigger on a pointer
 * surface, and a bottom sheet titled with the row's name on a compact one.
 * Choosing a row closes the menu before the row's own action runs, so
 * whatever that action opens is the one overlay.
 */
export function RowMenu({
  label,
  title,
  entries,
  testID,
}: {
  /** The trigger's and the menu's accessible name. */
  label: string;
  /** What the compact sheet is titled: the row's own name. */
  title: string;
  entries: readonly RowMenuEntry[];
  testID?: string;
}) {
  const compact = useCompact();
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const rows = useMemo(
    () =>
      entries.map((entry): DropdownListEntry => ({
        id: entry.id,
        label: entry.label,
        type: "item",
        tone: entry.danger ? "danger" : "default",
        testID: entry.testID,
        onPress: () => {
          setOpen(false);
          entry.onPress();
        },
      })),
    [entries],
  );
  return (
    <div className="fo-row-menu">
      <Button
        accessibilityLabel={label}
        tone="plain"
        shape="square"
        size="sm"
        icon={icons.more}
        hasPopup="menu"
        expanded={open}
        // The same touch-target rule as `Action`: 44px on a compact surface,
        // the control's own scale with a wider hit area under a pointer.
        minTouchTarget={compact ? 44 : undefined}
        hitSlop={compact ? undefined : 8}
        buttonRef={anchor}
        onPress={() => setOpen((current) => !current)}
        testID={testID}
      />
      <SheetMenu
        label={label}
        title={title}
        anchorRef={anchor}
        open={open}
        onClose={close}
        entries={rows}
        testID={testID}
      />
    </div>
  );
}
