import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

/**
 * The popup state of a row that opens a submenu, which the package's rows do
 * not take as props: a mark in the row's trailing slot writes it on the row
 * itself each time the row draws, so the row says that it opens a menu, and
 * whether that menu is open, from its first frame.
 */
export function withPopup(
  entry: DropdownListEntry,
  expanded: boolean,
): DropdownListEntry {
  if (entry.type !== "item" && entry.type !== "footer") return entry;
  const right = entry.right;
  return {
    ...entry,
    right: (state) => (
      <PopupMark expanded={expanded}>
        {typeof right === "function" ? right(state) : right}
      </PopupMark>
    ),
  };
}

function PopupMark({
  expanded,
  children,
}: {
  expanded: boolean;
  children: ReactNode;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const row = mark.current?.closest('[role="menuitem"]');
    row?.setAttribute("aria-haspopup", "menu");
    row?.setAttribute("aria-expanded", String(expanded));
  });
  return (
    <span ref={mark} style={{ display: "contents" }}>
      {children}
    </span>
  );
}
