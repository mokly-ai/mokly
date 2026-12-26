import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { routeHref } from "../src/shell/routes.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { panel, renderHostedViewer, tab } from "./host_tab_fixture.js";
import { heldEmbeddedMarkup } from "./presentation_v7_helpers.js";

/** The stepper of the routed entry: its count and the address of each step. */
function stepper(screenPath: string | null, snapshotId?: string) {
  document.body.innerHTML = heldEmbeddedMarkup({
    selection: { screenPath, ...(snapshotId ? { snapshotId } : {}) },
  });
  const group = document.querySelector("[data-change-stepper]");
  if (!group) return undefined;
  const step = (name: string) =>
    group.querySelector(`[aria-label="${name}"]`)?.getAttribute("href");
  return {
    count: group.querySelector(".mbk-change-stepper-count")?.textContent,
    inPanel: group.closest('[data-floating-panel="right"]') !== null,
    next: step("Next change"),
    previous: step("Previous change"),
  };
}

test("every entry that Changes lists has the stepper outside the panel, an added and a removed one included, and its steps open the entries before and after it", (t) => {
  registerDom(t);
  const snapshot = (path: string) => {
    const id = rawIndexFixture().removedEntries.find(
      ({ entry }) => entry.path === path,
    )?.snapshotId;
    assert.ok(id, path);
    return id;
  };
  const retired = "product/browse/home/retired";
  const removedPage = "product/removed-page";
  // A changed screen. The step to its removed variant names the snapshot of
  // the variant's record.
  assert.deepEqual(stepper("product/browse/home"), {
    count: "Change 3 of 5",
    inPanel: false,
    next: routeHref(retired, undefined, { snapshot: snapshot(retired) }),
    previous: routeHref("product/browse/details"),
  });
  // An added document is the first change, and a removed page the last.
  assert.deepEqual(stepper("product"), {
    count: "Change 1 of 5",
    inPanel: false,
    next: routeHref("product/browse/details"),
    previous: null,
  });
  assert.deepEqual(stepper(removedPage, snapshot(removedPage)), {
    count: "Change 5 of 5",
    inPanel: false,
    next: null,
    previous: routeHref(retired, undefined, { snapshot: snapshot(retired) }),
  });
});

test("an entry that the Changes filter does not list and the home have no stepper", (t) => {
  registerDom(t);
  assert.equal(stepper("guide"), undefined);
  assert.equal(stepper(null), undefined);
});

test("a step keeps the selected tab, and the stepper stays mounted, so a repeated press needs no pointer move", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: { screenPath: "product/browse/home" },
  });
  await act(async () => {
    fireEvent.click(tab(viewer.container, "Inspect"));
  });
  const group = () => viewer.container.querySelector("[data-change-stepper]");
  const first = group();
  assert.match(first?.textContent ?? "", /^Change 3 of 5/);
  await act(async () => {
    fireEvent.click(first!.querySelector('[data-change-step="previous"]')!);
    await flush();
  });
  assert.match(group()?.textContent ?? "", /^Change 2 of 5/);
  assert.equal(group() === first, true);
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
});
