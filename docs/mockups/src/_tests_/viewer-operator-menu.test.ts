/**
 * The open menus of `product/viewer/standalone/operator-menu`: the menus of
 * an operator, whose account rows hold Operator beneath Settings. The menus of
 * every other reader, which hold no Operator, are checked in
 * `viewer-account-menu.test.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse, parseFragment } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Icon } from "../screens/product/icons";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { destination, linksIn } from "./drawn-page";

type Node = DefaultTreeAdapterMap["node"];

const menuPath = "product/viewer/standalone/operator-menu";

/** The items of an operator's account rows, in their order. */
const operatorItems = ["Settings", "Operator", "Docs", "Changelog", "Sign out"];

/** One whole drawn view of the menus' page, the bar included. */
function page(viewport: Viewport, scheme: "light" | "dark" = "light"): Node {
  return parse(readFileSync(screenFile(menuPath, viewport, scheme), "utf8"));
}

/** Every account menu on a page. */
function accountMenus(node: Node) {
  return elements(
    node,
    (element) =>
      attribute(element, "role") === "menu" &&
      attribute(element, "aria-label") === "Account",
  );
}

/** The outlines that a part's glyphs draw. */
function outlines(node: Node): string[] {
  return elements(node, (element) => element.tagName === "path").map(
    (path) => attribute(path, "d") ?? "",
  );
}

test("an operator's every menu holds Operator beneath Settings", () => {
  for (const viewport of ["desktop", "mobile"] as const)
    for (const scheme of ["light", "dark"] as const) {
      const where = viewport + " " + scheme;
      // A desktop view draws the account menu and More, and a phone More.
      const menus = accountMenus(page(viewport, scheme));
      assert.equal(menus.length, viewport === "desktop" ? 2 : 1, where);
      for (const menu of menus)
        assert.deepEqual(
          elements(
            menu,
            (element) => attribute(element, "role") === "menuitem",
          ).map(label),
          operatorItems,
          where,
        );
    }
});

test("Operator opens the operator section's overview, with the shield glyph", () => {
  const shield = outlines(
    parseFragment(
      renderToStaticMarkup(createElement(Icon, { name: "access" })),
    ),
  );
  for (const viewport of ["desktop", "mobile"] as const)
    for (const menu of accountMenus(page(viewport))) {
      const [row] = elements(
        menu,
        (element) =>
          attribute(element, "role") === "menuitem" &&
          label(element) === "Operator",
      );
      assert.ok(row, viewport);
      assert.equal(destination(row), "product/operator/overview", viewport);
      assert.deepEqual(outlines(row), shield, viewport);
    }
  const [links] = byClass(page("mobile"), "catalogue-links");
  assert.ok(links);
  assert.deepEqual(linksIn(links).map(destination).slice(0, 2), [
    "product/settings/sections",
    "product/operator/overview",
  ]);
});
