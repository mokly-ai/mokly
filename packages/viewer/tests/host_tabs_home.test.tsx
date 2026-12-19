import assert from "node:assert/strict";
import { test } from "node:test";

import { within } from "@testing-library/react";

import type { ViewerPanelTab } from "../src/host/types.js";

import {
  agentTab,
  panel,
  renderHostedViewer,
  reviewTab,
} from "./host_tab_fixture.js";

for (const screenPath of [null, "unknown-item"])
  test(`with no entry, at ${screenPath ?? "the catalogue home"}, the right panel holds the host tabs alone and shows the first, which the host hears`, async (t) => {
    const heard: ViewerPanelTab[] = [];
    const viewer = await renderHostedViewer(t, {
      defaultSelection: { screenPath },
      onPanelTabChange: (tab) => heard.push(tab),
      slots: { hostTabs: [agentTab, reviewTab] },
    });
    const shown = panel(viewer.container);
    assert.deepEqual(
      [shown.tabs, shown.selected, heard],
      [["Agent", "Review"], ["Agent"], ["agent"]],
    );
    assert.equal(
      within(viewer.container).getByRole("tabpanel").textContent,
      "Agent panel Open Action",
    );
  });

test("with no entry and no host tab, the viewer has no right panel", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: { screenPath: null },
  });
  assert.equal(
    viewer.container.querySelector('[data-floating-panel="right"]'),
    null,
  );
});
