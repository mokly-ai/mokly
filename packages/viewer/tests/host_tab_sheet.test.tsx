import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { createRef } from "react";

import type { MoklyViewerHandle, ViewerHostTab } from "../src/host/types.js";

import {
  agentTab,
  dock,
  HOME,
  panel,
  renderHostedViewer,
  tab,
  type HostProps,
} from "./host_tab_fixture.js";

const home = { screenPath: HOME, viewport: "desktop" } as const;

/** The height of a sheet: closed, compact or expanded. */
function sheet(container: HTMLElement, side: "left" | "right" = "right") {
  const element = container.querySelector(`[data-floating-panel="${side}"]`);
  if (!element) throw new Error(`No ${side} panel`);
  if (!element.hasAttribute("data-sheet-open")) return "closed";
  return element.hasAttribute("data-sheet-expanded") ? "expanded" : "compact";
}

/** Press the dock's control whose text or name is `label`. */
async function pressDock(container: HTMLElement, label: string) {
  const group = within(container).getByRole("group", {
    name: "Canvas controls",
  });
  const control = within(group)
    .getAllByRole("button")
    .find(
      (button) =>
        button.textContent === label ||
        button.getAttribute("aria-label") === label,
    );
  if (!control) throw new Error(`No dock control ${label}`);
  await act(async () => {
    fireEvent.click(control);
  });
}

/** Press a control of the panel, such as a tab or the sheet's grabber. */
async function press(control: HTMLElement) {
  await act(async () => {
    fireEvent.click(control);
  });
}

/** The panel sheet's grabber, by the name that says what a press does. */
function grabber(container: HTMLElement, name: string): HTMLElement {
  return within(container).getByRole("button", { name });
}

test("without a sheet height and without showPanel, the panel's sheet stays closed and opens at its compact height", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      onPanelTabChange: () => undefined,
      panelTab: "agent",
      slots: { hostTab: agentTab },
    },
    "compact",
  );
  assert.equal(sheet(viewer.container), "closed");
  await pressDock(viewer.container, "Agent");
  assert.equal(sheet(viewer.container), "compact");
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
});

test("the host tab's expanded height opens the sheet expanded on the host tab, and Inspect and Changes keep the sheet's height", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      slots: { hostTab: { ...agentTab, sheetHeight: "expanded" } },
    },
    "compact",
  );
  const heights: string[] = [];
  const record = () => heights.push(sheet(viewer.container));
  await pressDock(viewer.container, "Browse");
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  // The reader can still make the sheet compact on the host tab.
  await press(grabber(viewer.container, "Make panel compact"));
  record();
  await press(tab(viewer.container, "Changes"));
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  await press(tab(viewer.container, "Inspect"));
  record();
  await press(grabber(viewer.container, "Make panel compact"));
  record();
  await press(tab(viewer.container, "Agent"));
  record();
  await press(
    within(viewer.container).getByRole("button", { name: "Close panel" }),
  );
  record();
  await pressDock(viewer.container, "Agent");
  record();
  assert.deepEqual(heights, [
    "compact",
    "expanded",
    "compact",
    "compact",
    "expanded",
    "expanded",
    "compact",
    "expanded",
    "closed",
    "expanded",
  ]);
});

test("while the sheet shows the host tab, it takes each new height that the host gives, and the reader's height holds until then", async (t) => {
  const props = (sheetHeight?: ViewerHostTab["sheetHeight"]): HostProps => ({
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab: "agent",
    slots: {
      hostTab:
        sheetHeight === undefined ? agentTab : { ...agentTab, sheetHeight },
    },
  });
  const viewer = await renderHostedViewer(t, props("compact"), "compact");
  const heights: string[] = [];
  const record = () => heights.push(sheet(viewer.container));
  await pressDock(viewer.container, "Agent");
  record();
  await viewer.rerender(props("expanded"));
  record();
  await viewer.rerender(props("compact"));
  record();
  await press(grabber(viewer.container, "Expand panel"));
  record();
  // A new host tab with the same height leaves the reader's height.
  await viewer.rerender(props("compact"));
  record();
  // A host tab without a height leaves the sheet as it is.
  await viewer.rerender(props());
  record();
  assert.deepEqual(heights, [
    "compact",
    "expanded",
    "compact",
    "expanded",
    "expanded",
    "expanded",
  ]);
});

test("over a drawn selection, the panel's sheet opens on the host tab at the host tab's expanded height, from the selection's pill and from the dock, and the sheet pan's request at the open does not lower it", async (t) => {
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      slots: { hostTab: { ...agentTab, sheetHeight: "expanded" } },
    },
    "compact",
  );
  const close = () =>
    press(
      within(viewer.container).getByRole("button", { name: "Close panel" }),
    );
  // The host tab becomes current, and the sheet closes on it.
  await pressDock(viewer.container, "Browse");
  await press(tab(viewer.container, "Agent"));
  await close();
  // While the host tab is current, a click on a frame selects the instance,
  // which the canvas draws, as in Inspect, and the pill above the dock names.
  await viewer.clickInstance();
  const heights: string[] = [sheet(viewer.container)];
  const record = () => heights.push(sheet(viewer.container));
  await press(
    within(viewer.container).getByRole("button", { name: /^Action\b/ }),
  );
  record();
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  await close();
  record();
  await pressDock(viewer.container, "Agent");
  record();
  assert.deepEqual(heights, ["closed", "expanded", "closed", "expanded"]);
});

test("showPanel opens the panel's sheet on the current tab, at the host tab's height, in place of the catalogue's sheet", async (t) => {
  const handle = createRef<MoklyViewerHandle>();
  const props = (panelTab: string): HostProps => ({
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab,
    ref: handle,
    slots: { hostTab: { ...agentTab, sheetHeight: "expanded" } },
  });
  const viewer = await renderHostedViewer(t, props("agent"), "compact");
  const show = () =>
    act(async () => {
      handle.current?.showPanel();
    });
  await pressDock(viewer.container, "Catalogue");
  assert.equal(sheet(viewer.container, "left"), "compact");
  await show();
  assert.deepEqual(
    [sheet(viewer.container, "left"), sheet(viewer.container)],
    ["closed", "expanded"],
  );
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  await press(
    within(viewer.container).getByRole("button", { name: "Close panel" }),
  );
  await viewer.rerender(props("inspect"));
  await show();
  assert.equal(sheet(viewer.container), "compact");
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
});

test("showPanel opens no sheet in the full layout", async (t) => {
  const handle = createRef<MoklyViewerHandle>();
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection: home,
      ref: handle,
      slots: { hostTab: { ...agentTab, sheetHeight: "expanded" } },
    },
    "full",
  );
  await act(async () => {
    handle.current?.showPanel();
  });
  assert.equal(sheet(viewer.container), "closed");
});

test("showPanel opens no sheet while no entry shows, so the dock stays", async (t) => {
  const handle = createRef<MoklyViewerHandle>();
  const viewer = await renderHostedViewer(
    t,
    { ref: handle, slots: { hostTab: agentTab } },
    "compact",
  );
  await act(async () => {
    handle.current?.showPanel();
  });
  assert.deepEqual(dock(viewer.container), ["Catalogue"]);
});
