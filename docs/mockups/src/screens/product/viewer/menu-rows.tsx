import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

/**
 * The list of a drawn cloud menu and its rows, which the account, More and
 * presence menus share. Firna's menu rows take no address, so the cloud draws
 * each list itself: one menu per group of rows, each row a menu item. A row
 * leads to the drawing of what it opens, or to a page of the public site. A
 * row whose outcome no drawing shows keeps the row's look and leads nowhere.
 * A drawing gives the role of a menu item only to a link or a registered
 * control, so that row draws no role and takes the default cursor.
 */

/**
 * Where one menu row leads: the catalogue entry its action opens, the page of
 * the public site that it links, or nowhere, where no drawing shows what the
 * row opens.
 */
export type RowDestination =
  | { to?: string | undefined; href?: undefined }
  | { href: string; to?: undefined };

/** One menu row: its glyph, its label, and where it leads. */
export type DrawnRow = {
  id: string;
  label: string;
  glyph: ReactNode;
} & RowDestination;

/**
 * One row's element: a link to the drawing or to the site page that it
 * opens, or the row alone where it leads nowhere.
 */
export function MenuRow({
  row,
  className,
  children,
}: {
  row: RowDestination;
  className: string;
  children: ReactNode;
}) {
  if (row.href !== undefined)
    return (
      <a className={className} href={row.href} role="menuitem">
        {children}
      </a>
    );
  if (row.to !== undefined)
    return (
      <MockLink className={className} to={row.to} role="menuitem">
        {children}
      </MockLink>
    );
  return <span className={className}>{children}</span>;
}

/**
 * One menu: its rows, each with its glyph in a column of one width, so every
 * label starts at one edge. A popover marks the keyboard's row, the first as
 * it opens, with the library's ring; the sheet has no keyboard and marks
 * none.
 */
export function Menu({
  label,
  rows,
  marked,
}: {
  label: string;
  rows: readonly DrawnRow[];
  marked?: string;
}) {
  return (
    <div className="fo-canvas-menu-list" role="menu" aria-label={label}>
      {rows.map((row) => (
        <MenuRow
          key={row.id}
          row={row}
          className={
            "fo-canvas-menu-row" +
            (row.id === marked ? " fo-canvas-menu-row-marked" : "")
          }
        >
          <span className="fo-canvas-menu-glyph">{row.glyph}</span>
          <span className="fo-canvas-menu-text">{row.label}</span>
        </MenuRow>
      ))}
    </div>
  );
}
