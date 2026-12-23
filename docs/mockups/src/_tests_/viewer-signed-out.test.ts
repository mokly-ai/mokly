/**
 * The viewer drawing of a reader who is not signed in,
 * `app/viewer/branch/signed-out`: the project's name is text, Sign in stands
 * in the avatar's place, and nothing that needs an account is drawn. More,
 * which a narrow bar and a phone open, offers the same.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { sample } from "../fixtures/product";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";

type Node = DefaultTreeAdapterMap["node"];

const signedOutPath = "app/viewer/branch/signed-out";

function page(viewport: Viewport): Node {
  return parse(
    readFileSync(screenFile(signedOutPath, viewport, "light"), "utf8"),
  );
}

function role(node: Node, name: string) {
  return elements(node, (element) => attribute(element, "role") === name);
}

function buttons(node: Node): string[] {
  return elements(node, (element) =>
    /^firna-button-[a-z]+$/.test(attribute(element, "data-testid") ?? ""),
  ).map(label);
}

/** The rows of each menu in one drawn document. */
function menus(node: Node): string[][] {
  return role(node, "menu").map((menu) =>
    byClass(menu, "fo-canvas-menu-row").map(label),
  );
}

/** What each link of the drawing opens. */
function links(node: Node): string[] {
  return elements(node, (element) => element.nodeName === "a").map(
    (link) => attribute(link, "href") ?? "",
  );
}

test("a signed-out reader's bar names the project in text and offers Sign in in the avatar's place", () => {
  const drawn = page("desktop");
  const [project, ...others] = byClass(drawn, "fo-top-project");
  assert.ok(project);
  assert.equal(others.length, 0);
  assert.equal(label(project), sample.workspace + " / " + sample.project);
  assert.deepEqual(buttons(project), []);
  const [full] = byClass(drawn, "fo-package-slot-end").filter(
    (slot) => byClass(slot, "fo-package-slot-compact").length === 0,
  );
  assert.ok(full);
  assert.deepEqual(
    buttons(full).filter((name) => name !== "" && name !== "History"),
    ["Share", "Sign in"],
  );
  assert.equal(byClass(drawn, "fo-canvas-avatar").length, 0);
  assert.equal(byClass(drawn, "fo-pill-join").length, 0);
  assert.equal(
    role(drawn, "tab").some((tab) => label(tab) === "Agent"),
    false,
  );
});

test("a signed-out reader's More has no project, Settings or Sign out, and offers Sign in", () => {
  for (const viewport of ["desktop", "mobile"] as const) {
    const drawn = page(viewport);
    assert.deepEqual(
      menus(drawn),
      [
        ["History", "Share"],
        ["Sign in", "Docs", "Changelog"],
      ],
      viewport,
    );
    assert.equal(role(drawn, "radiogroup").length, 1, viewport);
    assert.equal(byClass(drawn, "fo-canvas-menu-identity").length, 0, viewport);
  }
});

test("each link of a signed-out reader's drawing opens sign-in or a page of the public site, never a signed-in reader's drawing", () => {
  for (const viewport of ["desktop", "mobile"] as const) {
    const drawn = page(viewport);
    const followed = links(drawn).filter((href) => !href.startsWith("#"));
    assert.ok(followed.length > 0, viewport);
    for (const href of followed)
      assert.match(href, /^https:\/\/|\/account\/sign-in\//, viewport);
  }
});
