/**
 * The presence drawings: where the rows of the list of people and the items
 * of a person's menu lead, and how the people's controls mark the menu that
 * they open. Each row and item that leads somewhere lands on a drawing of its
 * own person. Where the open menu stands under its control is checked in
 * `viewer-presence.spec.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { listedPerson, menuPerson } from "../fixtures/presence";
import type { PresencePerson } from "../fixtures/presence";
import { publication, pullRequest } from "../fixtures/publications";
import {
  listedMenuPath,
  peoplePath,
  personMenuPath,
} from "../screens/product/viewer/presence-destinations";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination } from "./drawn-page";
import { inventoryPages } from "./product-inventory";

type Node = DefaultTreeAdapterMap["node"];

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** One whole drawn view, the bar and the open menus included. */
function page(path: string, viewport: Viewport): Node {
  return parse(readFileSync(screenFile(path, viewport), "utf8"));
}

/** Every menu of a view with this name. */
function menus(node: Node, name: string): Element[] {
  return elements(
    node,
    (element) =>
      attribute(element, "role") === "menu" &&
      attribute(element, "aria-label") === name,
  );
}

/** Each row of a view's menus with this name: its words, and where it leads. */
function rows(node: Node, name: string): [string, string | undefined][] {
  return menus(node, name).flatMap((menu) =>
    byClass(menu, "fo-canvas-menu-row").map(
      (row): [string, string | undefined] => {
        const [text] = byClass(row, "fo-canvas-menu-text");
        return [
          text ? label(text) : "",
          row.tagName === "a" ? destination(row) : undefined,
        ];
      },
    ),
  );
}

/** The names of the people whose menus a view draws, without the list. */
function personMenus(node: Node): string[] {
  return elements(
    node,
    (element) =>
      attribute(element, "role") === "menu" &&
      attribute(element, "aria-label") !== "People here",
  ).map((menu) => attribute(menu, "aria-label") ?? "");
}

const drawn = new Set(inventoryPages().map(({ path }) => path));

test("each row of the list of people leads to the menu of the person on that row", () => {
  // Alex's menu and Jordan Lee's are drawn. The full bar's overflow lists
  // Jordan Lee, and the compact bar's control and a phone's sheet list all.
  const linked = {
    desktop: ["Jordan Lee", "Alex", "Jordan Lee"],
    mobile: ["Alex", "Jordan Lee"],
  };
  for (const viewport of viewports) {
    const leading = rows(page(peoplePath, viewport), "People here").filter(
      (row): row is [string, string] => row[1] !== undefined,
    );
    assert.deepEqual(
      leading.map(([name]) => name),
      linked[viewport],
      viewport,
    );
    for (const [name, to] of leading) {
      const where = viewport + " " + name + " → " + to;
      assert.ok(drawn.has(to), where);
      assert.deepEqual(
        [...new Set(personMenus(page(to, viewport)))],
        [name],
        where,
      );
    }
  }
});

test("Go to and Follow in a person's menu lead only to drawings of that person", () => {
  // Alex reads the pull request, and a drawing follows Alex there. Jordan
  // Lee is at Home on the branch, and no drawing follows Jordan Lee.
  const cases: [string, PresencePerson, string, string[]][] = [
    [personMenuPath, menuPerson, pullRequest.number, ["Go to", "Follow"]],
    [listedMenuPath, listedPerson, publication.branch, ["Go to"]],
  ];
  for (const [path, person, reference, leading] of cases)
    for (const viewport of viewports) {
      const items = rows(page(path, viewport), person.name);
      const where = viewport + " " + person.name;
      const to = (wanted: string) =>
        items.flatMap(([item, target]) =>
          item === wanted && target !== undefined ? [target] : [],
        );
      assert.deepEqual(
        [...new Set(items.filter(([, target]) => target).map(([i]) => i))],
        leading,
        where,
      );
      // Go to opens the person's reference, which the page's heading names.
      for (const target of to("Go to")) {
        assert.ok(drawn.has(target), where + " Go to → " + target);
        const titles = elements(
          page(target, viewport),
          (element) => element.tagName === "h1",
        ).map(label);
        assert.ok(
          titles.some((title) => title.includes(reference)),
          where + " Go to → " + target + ": " + titles.join(" | "),
        );
      }
      // Follow opens the drawing whose bar stops following that person.
      for (const target of to("Follow")) {
        assert.ok(drawn.has(target), where + " Follow → " + target);
        const stops = elements(page(target, viewport), (element) =>
          (attribute(element, "aria-label") ?? "").startsWith("Stop following"),
        ).map((element) => attribute(element, "aria-label"));
        assert.deepEqual(
          [...new Set(stops)],
          ["Stop following " + person.name],
          where + " Follow → " + target,
        );
      }
    }
});

test("the people's controls open a menu, and a menu drawing draws only its control open", () => {
  // The full bar opens Alex's menu under Alex's avatar, and the list and a
  // listed person's menu under the overflow; the compact bar opens each
  // under its one control.
  const open: Record<string, Record<Viewport, string[]>> = {
    [personMenuPath]: {
      desktop: ["Alex, Home · #1", "7 people here"],
      mobile: ["7 people here"],
    },
    [peoplePath]: {
      desktop: ["4 more people", "7 people here"],
      mobile: ["7 people here"],
    },
    [listedMenuPath]: {
      desktop: ["4 more people", "7 people here"],
      mobile: ["7 people here"],
    },
  };
  const presence = "product/viewer/standalone/presence";
  const paths = [
    presence,
    presence + "/many",
    presence + "/following",
    presence + "/reconnecting",
    ...Object.keys(open),
  ];
  for (const path of paths)
    for (const viewport of viewports) {
      const view = page(path, viewport);
      const where = viewport + " " + path;
      const controls = [
        ...byClass(view, "fo-presence-person"),
        ...byClass(view, "fo-presence-compact"),
      ].map((wrapper) => {
        const [control, ...more] = elements(
          wrapper,
          (element) => attribute(element, "aria-haspopup") !== undefined,
        );
        assert.ok(control && more.length === 0, where + " one control");
        assert.equal(attribute(control, "aria-haspopup"), "menu", where);
        return control;
      });
      assert.deepEqual(
        controls
          .filter((control) => attribute(control, "aria-expanded") === "true")
          .map((control) => attribute(control, "aria-label")),
        open[path]?.[viewport] ?? [],
        where,
      );
    }
});
