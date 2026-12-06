import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";
import { createRef } from "react";

import type {
  MoklyViewerHandle,
  ViewerPanelTab,
  ViewerSelection,
} from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  agentTab,
  HOME,
  panel,
  renderHostedViewer,
  tab,
} from "./host_tab_fixture.js";

const selection: ViewerSelection = {
  screenPath: HOME,
  view: "all",
  viewport: "desktop",
  colorScheme: "light",
  search: "",
  tags: [],
};

test("the host hears the panel go and come back while the viewer replaces its contents", async (t) => {
  const shown: boolean[] = [];
  const props = {
    onPanelShownChange: (next: boolean) => shown.push(next),
    onSelectionChange: () => undefined,
    slots: { hostTab: agentTab },
  };
  const viewer = await renderHostedViewer(t, { ...props, selection });
  assert.deepEqual(shown, [true]);
  // A new frame adapter replaces the loaded contents: the panel goes while
  // the new contents load the entry, and comes back once they draw it.
  await viewer.replace({ ...props, selection }, true);
  assert.deepEqual(shown, [true, false, true]);
  // An unavailable selection shows no panel, and its recovery shows it again.
  await viewer.replace({
    ...props,
    selection: { ...selection, screenPath: "missing" },
  });
  assert.deepEqual(shown, [true, false, true, false]);
  await viewer.replace({ ...props, selection });
  assert.deepEqual(shown, [true, false, true, false, true]);
});

test("a choice of a tab that the panel does not show emits nothing", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: { screenPath: HOME, viewport: "desktop" },
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "changes",
    slots: { hostTab: agentTab },
  });
  // The guide has no Changes, so the panel shows Inspect while the host
  // keeps Changes.
  const row = viewer.container.querySelector(
    'a[data-nav-row][data-entry-id="guide"]',
  );
  assert.ok(row);
  await act(async () => {
    fireEvent.click(row);
    await flush();
  });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  await act(async () => {
    fireEvent.click(tab(viewer.container, "Inspect"));
  });
  assert.deepEqual(heard, []);
  await act(async () => {
    fireEvent.click(tab(viewer.container, "Agent"));
  });
  assert.deepEqual(heard, ["host"]);
});

test("showPanel of the host tab does nothing on a panel without one", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const ref = createRef<MoklyViewerHandle>();
  const viewer = await renderHostedViewer(t, {
    defaultSelection: { screenPath: HOME, viewport: "desktop" },
    onPanelTabChange: (next) => heard.push(next),
    ref,
  });
  await act(async () => {
    ref.current?.showPanel("host");
    await flush();
  });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  assert.deepEqual(heard, []);
});
