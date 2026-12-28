import assert from "node:assert/strict";
import { test } from "node:test";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { HOME, renderHostedViewer } from "./host_tab_fixture.js";

/*
 * The host's `statusEnd` slot after the shown entry's change status: in the
 * head of its section on a wide canvas, and in the entry bar of the compact
 * layout, where the section has no head.
 */

const home = { screenPath: HOME, viewport: "desktop" } as const;
const live = <span data-live="">Live</span>;

/** The parts of a head, by their slot name or else by their text. */
function parts(head: Element | null): (string | null)[] {
  return [...(head?.children ?? [])].map(
    (part) => part.getAttribute("data-mokly-slot") ?? part.textContent,
  );
}

test("on a wide canvas the section's head holds the host's statusEnd content after the change status, and the entry bar holds none", async (t) => {
  const { container } = await renderHostedViewer(
    t,
    { defaultSelection: home, slots: { statusEnd: live } },
    "full",
  );
  const head = container.querySelector(".mbk-canvas-section-head");
  assert.deepEqual(parts(head).slice(-2), ["Changed", "statusEnd"]);
  assert.equal(
    head?.querySelector('[data-mokly-slot="statusEnd"]')?.innerHTML,
    '<span data-live="">Live</span>',
  );
  const bar = container.querySelector("[data-entry-bar]");
  assertSameElement(bar?.querySelector("[data-mokly-slot]"), null);
});

test("in the compact layout the entry bar holds the host's statusEnd content after the change status", async (t) => {
  const { container } = await renderHostedViewer(
    t,
    { defaultSelection: home, slots: { statusEnd: live } },
    "compact",
  );
  assertSameElement(container.querySelector(".mbk-canvas-section-head"), null);
  const title = container.querySelector(".mbk-entry-bar-title");
  assert.deepEqual(parts(title).slice(-2), ["Changed", "statusEnd"]);
  assert.equal(
    container.querySelectorAll('[data-mokly-slot="statusEnd"]').length,
    1,
  );
});

test("a host without statusEnd gets a head with nothing after the change status", async (t) => {
  const { container } = await renderHostedViewer(
    t,
    { defaultSelection: home },
    "full",
  );
  const head = container.querySelector(".mbk-canvas-section-head");
  assert.equal(parts(head).at(-1), "Changed");
  assertSameElement(
    container.querySelector('[data-mokly-slot="statusEnd"]'),
    null,
  );
});
