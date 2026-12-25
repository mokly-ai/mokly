/**
 * A list that shows no markers. Its rule removes them, and Safari exposes a
 * list without markers as a group, so a reader loses the list and its item
 * count. This list therefore always states its role.
 */

import type { ReactNode } from "react";

export function PlainList({
  as: List = "ul",
  children,
  className,
  label,
}: {
  /** The list's element. An `ol` holds items whose order has a meaning. */
  as?: "ol" | "ul" | undefined;
  /** The items of the list, each an `li` element. */
  children: ReactNode;
  /** The classes whose rules set the list's own layout. */
  className: string;
  /** The list's accessible name. */
  label?: string | undefined;
}) {
  return (
    <List
      aria-label={label}
      className={`mbk-plain-list ${className} mbk-reset`}
      role="list"
    >
      {children}
    </List>
  );
}
