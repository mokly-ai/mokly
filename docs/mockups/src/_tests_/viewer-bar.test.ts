/**
 * The Canvas bar of the viewer drawings and its open account menu. The full
 * bar holds the project switcher, the publication pill, History, Share and
 * the account's avatar, and the compact bar the pill and More. The project
 * switcher is one control that leads with the workspace and keeps the whole
 * name; each pill is one control that draws the reference in its face and
 * the SHA, named by both, and no state; the avatar's control keeps the
 * reader's whole
 * name, with the initials outside it; History's clock and More's chevron are
 * their controls' own. Share is filled only where it is the screen's one
 * primary action. The menus that the avatar and More open are checked in
 * `viewer-account-menu.test.ts`, and the waits of the bar in
 * `viewer-waits.test.ts` and `viewer-reference-wait.test.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { sample } from "../fixtures/product";
import { denseViewerChrome } from "../fixtures/product-states";
import { publication, pullRequest } from "../fixtures/publications";
import { viewBranch } from "../fixtures/view-sandbox";

import { screenFile } from "./catalogue-paths";
import type { Scheme, Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination } from "./drawn-page";

type Node = DefaultTreeAdapterMap["node"];

/** One whole drawn document, the bar in the package's slots included. */
function page(
  id: string,
  viewport: Viewport = "desktop",
  scheme: Scheme = "light",
): Node {
  return parse(readFileSync(screenFile(id, viewport, scheme), "utf8"));
}

/** The one element of a class inside a part, or a failure naming it. */
function one(node: Node, className: string): Element {
  const [found, ...more] = byClass(node, className);
  assert.ok(found, "no " + className);
  assert.equal(more.length, 0, "more than one " + className);
  return found;
}

/** The registered buttons inside one part, in document order. */
function buttonsIn(node: Node): Element[] {
  return elements(node, (element) =>
    /^firna-button-[a-z]+$/.test(attribute(element, "data-testid") ?? ""),
  );
}

/** Every link inside one part, in document order. */
function linksIn(node: Node): Element[] {
  return elements(node, (element) => element.tagName === "a");
}

const named = sample.workspace + " / " + sample.project;
const menuPath = "app/viewer/menus/account-menu";

/** The cloud's own bar over a view sandbox that starts, for Cal. */
const liveStarting = "app/viewer/branch/live/starting";

/** The one control that fills a pill, or a failure naming the pill. */
function pillControl(pill: Element, where: string): Element {
  const [control, ...more] = buttonsIn(pill);
  assert.ok(control, where);
  assert.equal(more.length, 0, where);
  return control;
}

test("each composition's pill is one control, named by every word it can show", () => {
  const drawn = page("app/viewer/branch");
  // Both bars draw their pill in the centre slot, and the compact bar leaves
  // its start slot empty, so its pill comes right after the package's mark.
  const compactness = (slot: Element) =>
    (attribute(slot, "class") ?? "")
      .split(/\s+/)
      .includes("fo-package-slot-compact");
  const centres = byClass(drawn, "fo-package-slot-center");
  const [fullCentre] = centres.filter((slot) => !compactness(slot));
  const [compactCentre] = centres.filter(compactness);
  assert.equal(centres.length, 2);
  assert.ok(fullCentre && compactCentre);
  assert.equal(
    byClass(drawn, "fo-package-slot-start").filter(compactness).length,
    0,
  );
  const full = one(fullCentre, "fo-canvas-pill");
  const compact = one(compactCentre, "fo-canvas-pill");
  // Each pill is one Button, which the pill's frame titles, named by the
  // whole branch and the short SHA, so a part that the compact pill leaves
  // out stays in the name. No state is named.
  const whole = [publication.branch, publication.sha].join(", ");
  for (const [pill, where] of [
    [full, "full"],
    [compact, "compact"],
  ] as const) {
    const control = pillControl(pill, where);
    assert.equal(attribute(control, "aria-label"), whole, where);
    assert.equal(attribute(pill, "title"), whole, where);
    assert.equal(byClass(control, "fo-canvas-pill-chevron").length, 1, where);
  }
  // The full pill draws the whole branch in mono, a hairline and the short
  // SHA inside its control, and no state's mark or phrase.
  const control = pillControl(full, "full");
  assert.equal(
    label(one(control, "fo-canvas-pill-branch")),
    publication.branch,
  );
  const state = one(control, "fo-top-state");
  assert.equal(byClass(state, "fo-top-state-detail").length, 0);
  assert.equal(byClass(state, "fo-state-mark").length, 0);
  assert.equal(byClass(state, "fo-canvas-pill-rule").length, 1);
  assert.equal(label(one(state, "mono-value")), publication.sha);
  // The compact pill draws the branch's last segment in mono, and leaves the
  // SHA out. It draws no mark.
  const short = pillControl(compact, "compact");
  assert.equal(byClass(short, "fo-canvas-pill-mark").length, 0);
  assert.equal(byClass(short, "fo-state-mark").length, 0);
  assert.equal(label(one(short, "fo-canvas-pill-branch")), "sydney-v1");
  assert.equal(byClass(compact, "fo-top-state").length, 0);
});

test("a pull request's pill keeps its number in semibold before its title in sans", () => {
  const drawn = page("app/viewer/pull-request");
  const reference = pullRequest.number + " " + pullRequest.title;
  // The pill names the pull request and its short SHA, with no author and
  // no state.
  const [full, compact, ...more] = byClass(drawn, "fo-canvas-pill");
  assert.ok(full && compact);
  assert.equal(more.length, 0);
  for (const [pill, shown] of [
    [full, reference],
    [compact, pullRequest.number],
  ] as const) {
    const control = pillControl(pill, shown);
    assert.equal(
      attribute(control, "aria-label"),
      [reference, pullRequest.sha].join(", "),
      shown,
    );
    assert.equal(label(one(control, "fo-canvas-pill-name")), shown);
    assert.equal(
      label(one(control, "fo-canvas-pill-number")),
      pullRequest.number,
    );
    assert.equal(byClass(control, "fo-canvas-pill-branch").length, 0, shown);
  }
  assert.equal(
    byClass(pillControl(full, "full"), "fo-top-state-detail").length,
    0,
  );
});

test("the avatar's control keeps the reader's whole name, and its initials stay outside it", () => {
  for (const [id, whole, initials] of [
    ["app/viewer/branch", sample.viewer.name, sample.viewer.initials],
    ["app/viewer/branch/account", denseViewerChrome.email, undefined],
  ] as const) {
    const account = one(page(id), "fo-canvas-account");
    const [control, ...more] = buttonsIn(account);
    assert.ok(control, id);
    assert.equal(more.length, 0, id);
    assert.equal(attribute(control, "aria-label"), whole, id);
    assert.equal(attribute(account, "title"), whole, id);
    const avatar = one(account, "fo-canvas-avatar");
    assert.equal(attribute(avatar, "aria-hidden"), "true", id);
    assert.match(label(avatar), /^[A-Z]{1,2}$/, id);
    if (initials) assert.equal(label(avatar), initials, id);
    assert.equal(byClass(control, "fo-canvas-avatar").length, 0, id);
  }
});

test("the project switcher is one control that leads with the workspace, and History and More draw their glyphs inside their controls", () => {
  const svg = (node: Element) => node.tagName === "svg";
  for (const id of ["app/viewer/branch", "app/viewer/branch/empty"]) {
    const drawn = page(id);
    // The one control reads as the whole name, is named by it and holds it
    // as its wrapper's tooltip, with the switcher's chevron inside it.
    const project = one(drawn, "fo-top-project");
    const [control, ...more] = buttonsIn(project);
    assert.ok(control, id);
    assert.equal(more.length, 0, id);
    assert.equal(label(control), named, id);
    assert.equal(attribute(control, "aria-label"), named, id);
    assert.equal(
      attribute(one(project, "fo-top-variable-control"), "title"),
      named,
      id,
    );
    assert.equal(elements(control, svg).length, 1, id);
    // History's clock and More's chevron are the registered Button's own.
    for (const name of ["History", "More"]) {
      const [button, ...others] = buttonsIn(drawn).filter(
        (candidate) => label(candidate) === name,
      );
      assert.ok(button, id + " " + name);
      assert.equal(others.length, 0, id + " " + name);
      assert.equal(elements(button, svg).length, 1, id + " " + name);
    }
  }
});

test("Share is filled only where it is the screen's one primary action", () => {
  const share = (id: string) =>
    elements(
      page(id),
      (element) =>
        /^firna-button-/.test(attribute(element, "data-testid") ?? "") &&
        label(element) === "Share",
    ).map((element) => attribute(element, "data-testid"));
  // The ready viewer, a panel open over it, and the cloud's own bar.
  assert.deepEqual(share("app/viewer/branch"), ["firna-button-primary"]);
  assert.deepEqual(share("app/viewer/menus/share"), ["firna-button-secondary"]);
  assert.deepEqual(share("app/viewer/branch/empty"), [
    "firna-button-secondary",
  ]);
});

test("the cloud's bar leads each control to its screen and draws no Settings", () => {
  const bar = one(page(liveStarting), "fo-top-bar");
  // The project's control is named by the whole name it shows.
  const [project] = linksIn(bar);
  assert.ok(project);
  assert.equal(attribute(project, "aria-label"), named);
  // History draws its label, or its glyph alone named by it, each a link,
  // and the glyph's holder around the link gives the name as its tooltip,
  // as it does for New branch's +.
  for (const name of ["History", "New branch"]) {
    const glyph = linksIn(bar).find(
      (link) => label(link) === "" && attribute(link, "aria-label") === name,
    );
    assert.ok(glyph && glyph.parentNode && "tagName" in glyph.parentNode);
    assert.equal(attribute(glyph.parentNode, "title"), name);
  }
  // The cloud is named by its machine's state, and opens that state's status.
  // Each pill is one link, named by the branch and the short SHA of the head
  // that the view sandbox checked out. For a reader who can start a branch,
  // New branch's + follows each pill and opens the dialog's drawing, because
  // a start needs no publication.
  const pill = viewBranch.name + ", " + viewBranch.sha;
  const plus = ["New branch", "app/viewer/branch/agent/new-branch"];
  assert.deepEqual(
    linksIn(bar).map((link) => [
      attribute(link, "aria-label") ?? label(link),
      destination(link),
    ]),
    [
      [named, "app/viewer/menus/projects"],
      [pill, "app/viewer/menus/switcher"],
      plus,
      [pill, "app/viewer/menus/switcher"],
      plus,
      ["Cloud machine, Starting", "app/viewer/menus/cloud-machine/starting"],
      ["History", "app/viewer/menus/command-palette/history"],
      ["History", "app/viewer/menus/command-palette/history"],
      ["Share", "app/viewer/menus/share"],
      [sample.viewer.name, menuPath],
      ["More", "app/viewer/menus/cloud-machine/starting"],
    ],
  );
  // More starts with the machine's status, so it opens the status where the
  // reference has a machine, and the account menu where it has none.
  for (const [id, path] of [
    [liveStarting, "app/viewer/menus/cloud-machine/starting"],
    ["app/viewer/branch/empty", menuPath],
  ] as const)
    for (const viewport of ["desktop", "mobile"] as const) {
      const more = linksIn(one(page(id, viewport), "fo-top-bar")).find(
        (link) => label(link) === "More",
      );
      assert.ok(more, id + " " + viewport);
      assert.equal(destination(more), path, id + " " + viewport);
    }
  for (const id of ["app/viewer/branch", liveStarting])
    for (const viewport of ["desktop", "mobile"] as const)
      assert.equal(
        buttonsIn(page(id, viewport)).some(
          (button) => label(button) === "Settings",
        ),
        false,
        id + " " + viewport,
      );
});
