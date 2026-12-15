/**
 * What the stage's tag row of an agent branch adds after the change status,
 * in the head that names the entry, the canvas section's on a desktop and
 * the entry bar on a phone: Live while the stage shows the live screens, or
 * Build failed in its place while serve's newest rebuild failed. The pill
 * keeps Live, because serve still serves the last screens that built.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentBranch } from "../fixtures/agent-session";

import { pathOf } from "./agent-waits-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { drawnPage } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

const agentPath = "product/viewer/standalone/agent";
const buildFailed = pathOf(agentPanelSituations, "build-failed", agentPath);

/** The head that names the entry on each viewport. */
const heads = {
  desktop: "mbk-canvas-section-head",
  mobile: "mbk-entry-bar-title",
} as const satisfies Record<Viewport, string>;

/** The pill's name, which says Live on both drawings. */
const pill = 'aria-label="' + agentBranch.name + ", " + agentCopy.states.live;

/** The first class of an element. */
function kind(element: Element): string {
  return (attribute(element, "class") ?? "").split(/\s+/)[0] ?? "";
}

// Catches Live left beside Build failed, a tag drawn outside the head that
// names the entry or before the change status, and a pill that leaves Live.
test("the tag row says Live, or Build failed in its place while the newest rebuild failed, and the pill keeps Live", () => {
  for (const [id, tag, words] of [
    [agentPath, "fo-agent-live", agentCopy.states.live],
    [buildFailed, "fo-agent-build-failed", agentCopy.buildFailed],
  ] as const)
    for (const viewport of viewports) {
      const where = id + " " + viewport;
      const page = drawnPage(id, viewport);
      const [slot, ...more] = elements(
        page.main,
        (element) => attribute(element, "data-mokly-slot") === "statusEnd",
      );
      assert.ok(slot, where);
      assert.equal(more.length, 0, where);
      assert.deepEqual(
        childElements(slot).map((child) => [kind(child), label(child)]),
        [[tag, words]],
        where,
      );
      const head = slot.parentNode as Element;
      assert.equal(kind(head), heads[viewport], where);
      const parts = childElements(head);
      const status = parts[parts.indexOf(slot) - 1];
      assert.ok(status, where);
      assert.equal(kind(status), "mbk-entry-status", where);
      assert.ok(page.html.includes(pill + '"'), where);
    }
});
