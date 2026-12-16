/**
 * Where a submenu stands beside its menu on a pointer surface, as
 * `viewer-chrome-agent-model-menu.md` places it: on the menu's right, its
 * first row level with the row that opened it, unless it would then pass
 * the bottom of the menu, where it ends level with the menu's bottom. A
 * submenu that does not fit on the right opens on the menu's left.
 */

/** A box on the page, in CSS pixels from the viewport's top left corner. */
export interface PageBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The gap between the menu and its submenu, as the catalogue draws it. */
export const submenuGap = 4;

/** The least room that the submenu keeps from each edge of the viewport. */
const margin = 8;

export function submenuPlace(input: {
  /** The menu's surface. */
  menu: PageBox;
  /** The row that opened the submenu. */
  row: PageBox;
  /** The submenu's surface, as it lays out. */
  size: { width: number; height: number };
  viewport: { width: number; height: number };
  /** The space between a surface's edge and its first row. */
  inset: number;
}): { left: number; top: number } {
  const { menu, row, size, viewport, inset } = input;
  const level = row.top - inset;
  const top = Math.max(
    margin,
    Math.min(
      level,
      menu.bottom - size.height,
      viewport.height - margin - size.height,
    ),
  );
  const right = menu.right + submenuGap;
  const fits = right + size.width <= viewport.width - margin;
  const left = fits ? right : menu.left - submenuGap - size.width;
  return { left: Math.max(margin, left), top };
}
