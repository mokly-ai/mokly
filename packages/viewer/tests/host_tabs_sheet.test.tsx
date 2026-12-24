import assert from "node:assert/strict";
import { test } from "node:test";

import { within } from "@testing-library/react";

import {
  agentTab,
  dock,
  grabber,
  HOME,
  panel,
  press,
  pressDock,
  renderHostedViewer,
  reviewTab,
  sheet,
  tab,
} from "./host_tab_fixture.js";

const home = { screenPath: HOME, viewport: "desktop" } as const;

test("the panel's sheet takes the height of each host tab as it becomes current, also from the other host tab", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      slots: {
        hostTabs: [
          { ...agentTab, sheetHeight: "expanded" },
          { ...reviewTab, sheetHeight: "compact" },
        ],
      },
    },
    "compact",
  );
  const heights: string[] = [];
  const record = () => heights.push(sheet(viewer.container));
  await pressDock(viewer.container, "Browse");
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  await press(tab(viewer.container, "Review"));
  record();
  // The reader's height holds on the tab until another tab becomes current.
  await press(grabber(viewer.container, "Expand panel"));
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  await press(grabber(viewer.container, "Make panel compact"));
  record();
  await press(tab(viewer.container, "Review"));
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  assert.deepEqual(heights, [
    "compact",
    "expanded",
    "compact",
    "expanded",
    "expanded",
    "compact",
    "compact",
    "expanded",
  ]);
});

test("two host tabs of the same height each give it as they become current, over the reader's height on the other", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      slots: {
        hostTabs: [
          { ...agentTab, sheetHeight: "expanded" },
          { ...reviewTab, sheetHeight: "expanded" },
        ],
      },
    },
    "compact",
  );
  const heights: string[] = [];
  const record = () => heights.push(sheet(viewer.container));
  // The reader makes an expanded sheet compact; a compact one stays as is.
  const makeCompact = async () => {
    const control = within(viewer.container).queryByRole("button", {
      name: "Make panel compact",
    });
    if (control) await press(control);
  };
  await pressDock(viewer.container, "Browse");
  await press(tab(viewer.container, "Agent"));
  record();
  await makeCompact();
  record();
  await press(tab(viewer.container, "Review"));
  record();
  await makeCompact();
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  assert.deepEqual(heights, [
    "expanded",
    "compact",
    "expanded",
    "compact",
    "expanded",
  ]);
});

test("the dock names the current host tab, opens the sheet on it at its height, and the selection's pill shows in it", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      slots: {
        hostTabs: [agentTab, { ...reviewTab, sheetHeight: "expanded" }],
      },
    },
    "compact",
  );
  const close = () =>
    press(
      within(viewer.container).getByRole("button", { name: "Close panel" }),
    );
  await pressDock(viewer.container, "Browse");
  await press(tab(viewer.container, "Review"));
  await close();
  assert.deepEqual(dock(viewer.container), [
    "Catalogue",
    "Review",
    "Fit",
    "Keyboard shortcuts",
  ]);
  assert.equal(
    viewer.container.querySelectorAll("[data-dock-control] [data-review-glyph]")
      .length,
    1,
  );
  await pressDock(viewer.container, "Review");
  assert.equal(sheet(viewer.container), "expanded");
  assert.deepEqual(panel(viewer.container).selected, ["Review"]);
  await close();
  // While Review is current, a click on a frame selects as in Inspect, and
  // the pill above the dock names the selection and opens the sheet.
  await viewer.clickInstance();
  await press(
    within(viewer.container).getByRole("button", { name: /^Action\b/ }),
  );
  assert.equal(sheet(viewer.container), "expanded");
  assert.deepEqual(panel(viewer.container).selected, ["Review"]);
});
