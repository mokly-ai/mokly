import assert from "node:assert/strict";
import { test } from "node:test";

import { submenuPlace } from "../../components/submenu-place";

/*
 * Where a submenu stands beside its menu: on the menu's right with its first
 * row level with the row that opened it, ending level with the menu's bottom
 * when it would pass it, and on the menu's left when it does not fit on the
 * right of the viewport.
 */

const menu = { left: 400, top: 100, right: 600, bottom: 300 };
const viewport = { width: 1280, height: 900 };

test("a submenu opens on the menu's right, its first row level with its row, and ends at the menu's bottom when it would pass it", () => {
  const row = { left: 404, top: 150, right: 596, bottom: 182 };
  assert.deepEqual(
    [
      submenuPlace({
        menu,
        row,
        size: { width: 168, height: 100 },
        viewport,
        inset: 4,
      }),
      submenuPlace({
        menu,
        row,
        size: { width: 168, height: 180 },
        viewport,
        inset: 4,
      }),
    ],
    [
      { left: 604, top: 146 },
      { left: 604, top: 120 },
    ],
  );
});

test("a submenu that does not fit on the right opens on the menu's left", () => {
  const row = { left: 404, top: 150, right: 596, bottom: 182 };
  assert.deepEqual(
    submenuPlace({
      menu,
      row,
      size: { width: 168, height: 100 },
      viewport: { width: 760, height: 900 },
      inset: 4,
    }),
    { left: 228, top: 146 },
  );
});
