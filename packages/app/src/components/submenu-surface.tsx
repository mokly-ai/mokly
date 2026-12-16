import {
  DROPDOWN_LAYERS,
  DropdownList,
  dropdownRowDomId,
  pushDropdownDismissLayer,
  removeDropdownDismissLayer,
  useDropdownSurfaceStyles,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, View } from "react-native";

import { submenuPlace } from "./submenu-place";

/**
 * A submenu's own surface beside its menu on a pointer surface, in the
 * chrome of the package's menus. The package's portal places a surface only
 * above or below its anchor, so this surface stands in a portal of its own
 * and takes its place from the menu's list and the row that opened it, which
 * the package names by `listId` and `dropdownRowDomId`. It registers as a
 * surface above the menu's, so a press on one of its rows is no outside
 * press for the menu. The menu owns the keyboard. Its own list has an ID,
 * so its rows have element IDs, and the row that the menu names takes the
 * focus once the surface stands in its place.
 */
export function SubmenuSurface({
  id,
  label,
  entries,
  active,
  onActiveIdChange,
  listId,
  focusRow,
  menuListId,
  rowId,
  minWidth,
  maxHeight,
}: {
  /** The surface's element ID, by which the menu knows its own keys. */
  id: string;
  label: string;
  entries: DropdownListEntry[];
  /** The keyboard's row. */
  active: string | null;
  onActiveIdChange: (id: string | null) => void;
  /** The `listId` of the submenu's own list. */
  listId: string;
  /** The row that takes the focus, with the count of its request. */
  focusRow: { id: string; turn: number } | undefined;
  /** The `listId` of the menu's list. */
  menuListId: string;
  /** The row of the menu that opened the submenu. */
  rowId: string;
  minWidth: number;
  maxHeight: number;
}) {
  const chrome = useDropdownSurfaceStyles();
  const surface = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>();
  const inset = surfaceInset(chrome.surface);

  useLayoutEffect(() => {
    const node = surface.current;
    const list = document.getElementById(menuListId);
    const row = document.getElementById(
      dropdownRowDomId(menuListId, rowId) ?? "",
    );
    if (!node || !list || !row) return;
    const box = list.getBoundingClientRect();
    const size = node.getBoundingClientRect();
    setPlace(
      submenuPlace({
        menu: {
          left: box.left - inset,
          top: box.top - inset,
          right: box.right + inset,
          bottom: box.bottom + inset,
        },
        row: row.getBoundingClientRect(),
        size: { width: size.width, height: size.height },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        inset,
      }),
    );
  }, [menuListId, rowId, inset, entries]);

  // A hidden surface takes no focus, so the row takes it once it is placed.
  const placed = place !== undefined;
  useLayoutEffect(() => {
    if (!placed || focusRow === undefined) return;
    document
      .getElementById(dropdownRowDomId(listId, focusRow.id) ?? "")
      ?.focus();
  }, [placed, focusRow, listId]);

  useLayoutEffect(() => {
    const layer = {
      surface: () => {
        const node = surface.current;
        return node
          ? {
              contains: (target: EventTarget | null) =>
                target instanceof Node && node.contains(target),
            }
          : null;
      },
    };
    pushDropdownDismissLayer(layer);
    return () => removeDropdownDismissLayer(layer);
  }, []);

  return createPortal(
    <div
      id={id}
      ref={surface}
      style={{
        position: "fixed",
        left: place?.left ?? 0,
        top: place?.top ?? 0,
        zIndex: DROPDOWN_LAYERS.surface,
        // The surface lays out once unseen, so its size places it.
        visibility: place === undefined ? "hidden" : "visible",
      }}
    >
      <View style={[chrome.surface, { position: "relative", minWidth }]}>
        <DropdownList
          label={label}
          listId={listId}
          listRole="menu"
          entries={entries}
          activeId={active}
          onActiveIdChange={onActiveIdChange}
          maxHeight={maxHeight}
          onClose={() => undefined}
        />
      </View>
    </div>,
    document.body,
  );
}

/** The space between a surface's outer edge and its rows: border and padding. */
function surfaceInset(style: unknown): number {
  const flat: { padding?: unknown; borderWidth?: unknown } =
    StyleSheet.flatten(style) ?? {};
  const padding = typeof flat.padding === "number" ? flat.padding : 0;
  const border = typeof flat.borderWidth === "number" ? flat.borderWidth : 0;
  return padding + border;
}
