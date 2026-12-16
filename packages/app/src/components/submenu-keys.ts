import {
  dropdownListNavigationItems,
  nextSelectableId,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useEffect, useLayoutEffect, useState } from "react";

/**
 * The keyboard of `SubmenuMenu` while it is open: the arrows move the
 * keyboard's row of the list that shows, the right arrow opens the row's
 * submenu, and the left arrow and Escape close it. Enter and Space press the
 * row. Tab and Shift+Tab close the menu and keep their key, so the focus
 * moves on. A key that the menu does not answer, such as Escape in the menu
 * itself, goes on to the package's own listeners. The menu answers only the
 * keys of its own controls, so a key in another control, such as Enter in a
 * message field, stays that control's.
 */

/** The keys that the menu answers while it is open. */
type Key = "down" | "up" | "press" | "right" | "left" | "escape";

const keys: Readonly<Record<string, Key>> = {
  ArrowDown: "down",
  ArrowUp: "up",
  Enter: "press",
  " ": "press",
  ArrowRight: "right",
  ArrowLeft: "left",
  Escape: "escape",
};

/**
 * Whether a key comes from the menu's own controls: the trigger, the menu's
 * surface and the submenu's surface, which `owners` gives as elements. The
 * body counts as the menu's, because a press on a row of a submenu leaves
 * the focus on the body.
 */
export function ownsKey(
  target: EventTarget | null,
  owners: readonly unknown[],
): boolean {
  if (!(target instanceof Node)) return false;
  if (target === document.body) return true;
  return owners.some(
    (owner) => owner instanceof Node && owner.contains(target),
  );
}

/**
 * The menu's keyboard while it is open. It listens on the window before the
 * package's own listeners on the document, so a key that it answers moves
 * only the list that it belongs to: the submenu's while one is open.
 */
export function useKeys(input: {
  open: boolean;
  /** The elements of the trigger, the menu's surface and the submenu's. */
  owners: () => readonly unknown[];
  onClose: () => void;
  menu: { rows: DropdownListEntry[]; active: string | null };
  submenu: { rows: DropdownListEntry[]; active: string | null } | undefined;
  inPlace: boolean;
  onMove: (id: string | null) => void;
  onOpen: (id: string) => void;
  onBack: () => void;
  isSubmenu: (id: string) => boolean;
}): void {
  const { open } = input;
  const latest = useLatest(input);
  useEffect(() => {
    if (!open) return;
    const listen = (event: KeyboardEvent) => {
      const now = latest.current;
      if (!ownsKey(event.target, now.owners())) return;
      // Tab goes on to the next control, so the menu closes behind it.
      if (event.key === "Tab") {
        now.onClose();
        return;
      }
      const key = keys[event.key];
      if (key === undefined) return;
      const within = now.inPlace || now.submenu !== undefined;
      const list = now.submenu ?? now.menu;
      if (!answer(key, list, within, now)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [open, latest]);
}

/** Answer one key, or nothing for a key that the package answers itself. */
function answer(
  key: Key,
  list: { rows: DropdownListEntry[]; active: string | null },
  within: boolean,
  input: Parameters<typeof useKeys>[0],
): boolean {
  const row = list.rows.find((entry) => entry.id === list.active);
  switch (key) {
    case "down":
    case "up":
      input.onMove(
        nextSelectableId(
          dropdownListNavigationItems(list.rows),
          list.active,
          key === "down" ? 1 : -1,
        ),
      );
      return true;
    case "press":
      if (row && "onPress" in row && !row.disabled) row.onPress?.();
      return true;
    case "right":
      if (within || row === undefined || !input.isSubmenu(row.id)) return false;
      input.onOpen(row.id);
      return true;
    case "left":
    case "escape":
      if (!within) return false;
      input.onBack();
      return true;
  }
}

/** A ref that always holds the newest value, for a listener that stays. */
function useLatest<T>(value: T): { readonly current: T } {
  const [held] = useState(() => ({ current: value }));
  useLayoutEffect(() => {
    held.current = value;
  });
  return held;
}
