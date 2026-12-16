import {
  DropdownList,
  DropdownPortal,
  dropdownListNavigationItems,
  dropdownRowDomId,
  selectedDropdownListEntryId,
  selectedOrFirstId,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { useId, useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import type { View } from "react-native";

import { AgentIcon } from "./agent-icons";
import { useKeys } from "./submenu-keys";
import { withPopup } from "./submenu-popup";
import { SubmenuSurface } from "./submenu-surface";

/**
 * A menu whose rows can open a submenu, which Firna's menus lack, built from
 * the package's portal, popover surface and list, as its `ResponsiveMenu`
 * is. On a pointer surface a submenu opens beside the menu, and on a phone it
 * takes the menu's place with Back and a line at its top. A row that opens a
 * submenu says so to a screen reader. The keyboard moves with the arrows,
 * opens a submenu with the right arrow, Enter or Space, and closes it with
 * the left arrow or Escape; Escape in the menu closes the menu, and Tab and
 * Shift+Tab close it and move the focus on. The focus follows the keyboard's
 * row: each arrow moves it to the row, an opened submenu takes it to its
 * row, and a closed one gives it back to the row that opened it, so a screen
 * reader names the row that Enter presses. The package's surface gives it
 * back to the trigger when the menu closes. The menu answers only the keys
 * of its trigger and its surfaces. A press on any other row runs it and
 * closes the menu.
 */

/** A submenu: its name, which its row shows, and its rows. */
export interface Submenu {
  label: string;
  entries: DropdownListEntry[];
}

const backId = "submenu-back";

/** The row that takes the focus, in the menu's list or the submenu's. */
interface FocusRow {
  list: "menu" | "submenu";
  id: string;
  /** Each request counts, so a row can take the focus again. */
  turn: number;
}

/** The keyboard's row of a list as it shows: its marked row, or its first. */
function firstActive(entries: DropdownListEntry[]): string | null {
  return selectedOrFirstId(
    dropdownListNavigationItems(entries),
    selectedDropdownListEntryId(entries),
  );
}

export function SubmenuMenu({
  label,
  anchorRef,
  open,
  onClose,
  entries,
  submenus,
  back,
  compact,
  align = "start",
  minWidth = 200,
  maxHeight = 400,
  testID,
}: {
  /** The menu's name, for the trigger and the surface. */
  label: string;
  anchorRef: RefObject<View | null>;
  open: boolean;
  onClose: () => void;
  /** The menu's rows. A row whose ID names a submenu opens it. */
  entries: DropdownListEntry[];
  submenus: Readonly<Record<string, Submenu>>;
  /** The words of Back, the first row of a submenu on a phone. */
  back: string;
  /** Whether the phone layout shows, where a submenu takes the menu's place. */
  compact: boolean;
  align?: "start" | "end";
  minWidth?: number;
  maxHeight?: number;
  testID?: string;
}) {
  const listId = useId();
  // The surfaces' elements, by which the keyboard knows its own keys, and
  // the submenu's list, whose rows the focus reaches by their IDs.
  const surfaceId = listId + "-surface";
  const submenuId = listId + "-submenu";
  const subListId = listId + "-sublist";
  const [view, setView] = useState<string>();
  const [active, setActive] = useState<string | null>(null);
  const [subActive, setSubActive] = useState<string | null>(null);
  const [focusRow, setFocusRow] = useState<FocusRow>();
  const submenu = view === undefined ? undefined : submenus[view];
  // A submenu stands beside the menu on a pointer surface, and in its place
  // on a phone, where its rows are rows of the menu's list.
  const focusOn = (list: FocusRow["list"], id: string | null) => {
    if (id === null) return;
    setFocusRow((last) => ({ list, id, turn: (last?.turn ?? 0) + 1 }));
  };

  // Each opening starts at the menu, on its marked row. Only an opening
  // resets the rows, so a new list keeps the keyboard's row.
  const [shownOpen, setShownOpen] = useState(open);
  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) {
      setView(undefined);
      setActive(firstActive(entries));
    }
  }

  const openSubmenu = (id: string) => {
    const next = submenus[id];
    if (next === undefined) return;
    const first = firstActive(next.entries);
    setActive(id);
    setView(id);
    setSubActive(first);
    focusOn(compact ? "menu" : "submenu", first);
  };
  const closeSubmenu = () => {
    if (view !== undefined) focusOn("menu", view);
    setView(undefined);
  };

  // The menu's list, and a submenu in its place, take the focus here; a
  // submenu beside the menu takes it once its surface stands in its place.
  useLayoutEffect(() => {
    if (!open || focusRow?.list !== "menu") return;
    document
      .getElementById(dropdownRowDomId(listId, focusRow.id) ?? "")
      ?.focus();
  }, [open, focusRow, listId]);

  // A press on a row: a submenu's row opens or closes it, Back closes the
  // submenu, and every other row runs once the menu has closed.
  const pressed = (entry: DropdownListEntry): DropdownListEntry => {
    if (entry.type !== "item" && entry.type !== "footer") return entry;
    if (entry.id === backId) return { ...entry, onPress: closeSubmenu };
    if (submenus[entry.id] !== undefined)
      return withPopup(
        {
          ...entry,
          onPress: () =>
            view === entry.id ? closeSubmenu() : openSubmenu(entry.id),
        },
        view === entry.id,
      );
    return {
      ...entry,
      onPress: () => {
        onClose();
        entry.onPress?.();
      },
    };
  };

  const menuRows = entries.map(pressed);
  const subRows = (submenu?.entries ?? []).map(pressed);
  const backRows: DropdownListEntry[] = [
    {
      id: backId,
      label: back,
      type: "item",
      leading: ({ color }) => <AgentIcon name="back" size={14} color={color} />,
      onPress: closeSubmenu,
    },
    { id: "submenu-back-end", label: "", type: "divider" },
  ];
  // On a phone the submenu takes the menu's place, under Back.
  const inPlace = compact && submenu !== undefined;
  const shown = inPlace ? [...backRows, ...subRows] : menuRows;
  const shownActive = inPlace ? subActive : active;

  useKeys({
    open,
    owners: () => [
      anchorRef.current,
      document.getElementById(surfaceId),
      document.getElementById(submenuId),
    ],
    onClose,
    menu: { rows: shown, active: shownActive },
    submenu:
      submenu === undefined || compact
        ? undefined
        : { rows: subRows, active: subActive },
    inPlace,
    onMove: (id) => {
      if (submenu === undefined) setActive(id);
      else setSubActive(id);
      focusOn(submenu === undefined || compact ? "menu" : "submenu", id);
    },
    onOpen: (id) => openSubmenu(id),
    onBack: closeSubmenu,
    isSubmenu: (id) => submenus[id] !== undefined,
  });

  return (
    <>
      <DropdownPortal
        align={align}
        anchorRef={anchorRef}
        maxHeight={maxHeight}
        minWidth={minWidth}
        onClose={onClose}
        open={open}
        testID={testID}
      >
        {(placement) => (
          <PopoverSurface
            label={inPlace ? submenu.label : label}
            nativeID={surfaceId}
          >
            <DropdownList
              label={inPlace ? submenu.label : label}
              listId={listId}
              listRole="menu"
              entries={shown}
              activeId={shownActive}
              onActiveIdChange={(id) => {
                // While a submenu stands beside it, the menu's keyboard row
                // stays on the row that opened it.
                if (inPlace) setSubActive(id);
                else if (submenu === undefined) setActive(id);
              }}
              maxHeight={placement.maxHeight}
              onClose={onClose}
            />
          </PopoverSurface>
        )}
      </DropdownPortal>
      {open && submenu !== undefined && !compact && view !== undefined && (
        <SubmenuSurface
          id={submenuId}
          label={submenu.label}
          entries={subRows}
          active={subActive}
          onActiveIdChange={setSubActive}
          listId={subListId}
          focusRow={focusRow?.list === "submenu" ? focusRow : undefined}
          menuListId={listId}
          rowId={view}
          minWidth={168}
          maxHeight={maxHeight}
        />
      )}
    </>
  );
}
