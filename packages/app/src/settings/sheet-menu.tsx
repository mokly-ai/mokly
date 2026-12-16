import { DropdownList } from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { ResponsiveMenu } from "@firna/ui/popover";
import type { RefObject } from "react";
import type { View } from "react-native";

import { Action } from "../components/action";
import { useCompact } from "../layout/viewport";

import { SettingsModal } from "./modal";

/**
 * The menu of a control in a settings section. On a pointer surface it is the
 * package's `ResponsiveMenu`, a non-modal popover anchored below the control
 * at its end edge; on a compact one it is a bottom sheet titled with `title`,
 * with Cancel, in the same frame every other compact overlay in settings
 * uses. The entries close the menu themselves before their own action runs,
 * so whatever that action opens is the one overlay.
 *
 * The popover marks the keyboard's row with a ring rather than a solid fill,
 * because it marks the first row as the menu opens and a destructive row filled
 * red reads as already chosen; the sheet marks none, having no keyboard.
 */
export function SheetMenu({
  label,
  title,
  anchorRef,
  open,
  onClose,
  entries,
  maxHeight = 320,
  testID,
}: {
  /** The menu's accessible name. */
  label: string;
  /** What the compact sheet is titled. */
  title: string;
  anchorRef: RefObject<View | null>;
  open: boolean;
  onClose: () => void;
  entries: DropdownListEntry[];
  maxHeight?: number;
  testID?: string;
}) {
  const compact = useCompact();
  if (compact)
    return (
      open && (
        <SettingsModal
          title={title}
          onClose={onClose}
          actions={
            <Action label="Cancel" tone="quiet" size="sm" onPress={onClose} />
          }
          testID={testID && testID + "-sheet"}
        >
          <DropdownList
            label={label}
            listRole="menu"
            entries={entries}
            activeId={null}
            maxHeight={maxHeight}
            onClose={onClose}
          />
        </SettingsModal>
      )
    );
  return (
    <ResponsiveMenu
      label={label}
      anchorRef={anchorRef}
      open={open}
      onClose={onClose}
      entries={entries}
      align="end"
      highlightVariant="ringFill"
      minWidth={200}
      maxHeight={maxHeight}
      testID={testID && testID + "-popover"}
    />
  );
}
