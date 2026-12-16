import {
  DropdownList,
  DropdownPortal,
  dropdownListNavigationItems,
  selectedDropdownListEntryId,
  selectedOrFirstId,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import { useId, useState } from "react";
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
 * Shift+Tab close it and move the focus on. The menu answers only the keys
 * of its trigger and its surfaces. A press on any other row runs it and
 * closes the menu.
 */

/** A submenu: its name, which its row shows, and its rows. */
export interface Submenu {
  label: string;
  entries: DropdownListEntry[];
}

const backId = "submenu-back";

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
  // The surfaces' elements, by which the keyboard knows its own keys.
  const surfaceId = listId + "-surface";
  const submenuId = listId + "-submenu";
  const [view, setView] = useState<string>();
  const [active, setActive] = useState<string | null>(null);
  const [subActive, setSubActive] = useState<string | null>(null);
  const submenu = view === undefined ? undefined : submenus[view];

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
    setActive(id);
    setView(id);
    setSubActive(firstActive(next.entries));
  };
  const closeSubmenu = () => setView(undefined);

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
    onMove: (id) => (submenu === undefined ? setActive(id) : setSubActive(id)),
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
          listId={listId}
          rowId={view}
          minWidth={168}
          maxHeight={maxHeight}
        />
      )}
    </>
  );
}
