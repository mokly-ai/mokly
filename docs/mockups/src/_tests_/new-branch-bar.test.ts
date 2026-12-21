/**
 * New branch's + on the cloud's own bar, which shows while a branch has no
 * ready publication. A start needs no publication, so the bar joins the + to
 * its pill for a reader who can start a branch, and the + opens the New
 * branch dialog's drawing, as the bar's other controls open theirs. While a
 * read decides the pill, the + waits with it. A reviewer and the readers of
 * a private project on Free see the pill alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { buttonsIn, destination, drawnPage } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** The drawing of the dialog that the + opens. */
const dialog = "product/viewer/standalone/agent/new-branch";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** The drawn controls named New branch. */
function plusControls(page: DrawnPage): Element[] {
  return elements(
    page.main,
    (element) =>
      /^firna-button-[a-z]+$/.test(attribute(element, "data-testid") ?? "") &&
      attribute(element, "aria-label") === "New branch",
  );
}

/** Whether an element carries a class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/**
 * How each drawing's bar draws the +: as a control, in its waiting form, or
 * not at all. Cal can start a branch, also while his stage starts a view
 * sandbox; the route's project read and a publication's read decide the pill
 * and the +; the private project on Free starts no branch; and Sam is a
 * reviewer with no member access.
 */
const bars = [
  ["product/viewer/standalone/live/starting", "control"],
  ["product/viewer/standalone/version", "control"],
  ["product/viewer/standalone/build", "control"],
  ["product/viewer/pull-request/live/starting", "control"],
  ["product/viewer/standalone/project-loading", "waiting"],
  ["product/viewer/standalone/publication-loading", "waiting"],
  ["product/viewer/standalone/plan", "none"],
  ["product/viewer/standalone/plan-loading", "none"],
  ["product/viewer/pull-request/plan", "none"],
  ["product/viewer/standalone/empty", "none"],
  ["product/viewer/pull-request/empty", "none"],
  ["product/viewer/standalone/build/reader", "none"],
] as const;

test("the cloud's own bar joins New branch's + to its pill for a reader who can start a branch", () => {
  for (const [path, plus] of bars)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawnPage(path, viewport);
      // The bar is the cloud's own, which the drawing's main landmark holds.
      assert.equal(byClass(page.main, "fo-top-bar").length, 1, at);
      const controls = plusControls(page);
      const frames = byClass(page.main, "fo-new-branch-frame");
      // A desktop drawing draws the full bar and the compact bar, each with
      // its own +, and a phone the compact bar alone. A waiting pill serves
      // both compositions, and so does its +.
      const drawn = plus === "control" ? (viewport === "desktop" ? 2 : 1) : 0;
      assert.equal(controls.length, drawn, at);
      assert.equal(frames.length, plus === "waiting" ? 1 : drawn, at);
      for (const control of controls)
        assert.equal(destination(control), dialog, at);
      for (const frame of frames) {
        // The + stands right after its pill, in one join.
        const join = frame.parentNode as Element;
        assert.ok(hasClass(join, "fo-pill-join"), at);
        const [pill, end, ...rest] = childElements(join);
        assert.ok(pill && hasClass(pill, "fo-canvas-pill"), at);
        assert.equal(end, frame, at);
        assert.equal(rest.length, 0, at);
        // A waiting + holds no control, only the placeholder of its box,
        // which assistive technology skips.
        if (plus !== "waiting") continue;
        assert.ok(hasClass(pill, "fo-canvas-pill-waiting"), at);
        assert.equal(buttonsIn(frame).length, 0, at);
        const [placeholder, ...more] = byClass(frame, "fo-wait-control");
        assert.ok(placeholder, at);
        assert.equal(more.length, 0, at);
        assert.equal(attribute(placeholder, "aria-hidden"), "true", at);
      }
    }
});
