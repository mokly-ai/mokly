import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { createRef } from "react";

import type {
  MoklyViewerHandle,
  ViewerPanelTab,
  ViewerSelection,
} from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  agentTab,
  dock,
  HOME,
  panel,
  renderHostedViewer,
  tab,
} from "./host_tab_fixture.js";

const home = { screenPath: HOME, viewport: "desktop" } as const;

test("the host tab follows Inspect and Changes, and panelTab shows its content in the hostTab slot", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "host",
    slots: { hostTab: agentTab },
  });
  const shown = panel(viewer.container);
  assert.deepEqual(shown.tabs, ["Inspect", "Changes", "Agent"]);
  assert.deepEqual(shown.selected, ["Agent"]);
  const body = within(viewer.container).getByRole("tabpanel", {
    name: "Agent",
  });
  const slot = body.querySelector('[data-mokly-slot="hostTab"]');
  assert.equal(slot?.parentElement, body);
  assert.equal(slot?.textContent, "Agent panel Open Action");
  // The dock names the host tab by its glyph and its label.
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Agent", "Fit"]);
  assert.equal(
    viewer.container.querySelectorAll("[data-dock-control] [data-agent-glyph]")
      .length,
    1,
  );
  // The dock's control opens the sheet on the current tab and chooses none.
  const group = within(viewer.container).getByRole("group", {
    name: "Canvas controls",
  });
  await act(async () => {
    fireEvent.click(within(group).getByRole("button", { name: "Agent" }));
  });
  assert.deepEqual(heard, []);
});

test("a host that names the tab hears the reader's choice, and the panel shows the tab that it passes", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const props = {
    defaultSelection: home,
    onPanelTabChange: (next: ViewerPanelTab) => heard.push(next),
    slots: { hostTab: agentTab },
  };
  const viewer = await renderHostedViewer(t, { ...props, panelTab: "host" });
  act(() => {
    fireEvent.click(tab(viewer.container, "Inspect"));
  });
  assert.deepEqual(heard, ["inspect"]);
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  await viewer.rerender({ ...props, panelTab: "inspect" });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  // The host's value reaches the panel without an echo.
  assert.deepEqual(heard, ["inspect"]);
});

test("a value that names no tab of the panel shows Inspect", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    // A host without types can pass any value.
    // @ts-expect-error -- "history" names no tab of the panel.
    panelTab: "history",
    slots: { hostTab: agentTab },
  });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
});

test("on an entry without Changes, a host's Changes shows Inspect in the panel and the dock", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab: "changes",
    slots: { hostTab: agentTab },
  });
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Changes", "Fit"]);
  // The guide has no Changes, and the host keeps its value.
  const row = viewer.container.querySelector(
    'a[data-nav-row][data-entry-id="guide"]',
  );
  assert.ok(row);
  await act(async () => {
    fireEvent.click(row);
    await flush();
  });
  assert.deepEqual(panel(viewer.container).tabs, ["Inspect", "Agent"]);
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Inspect", "Fit"]);
});

test("without panelTab the viewer keeps the tab and reports each change", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    slots: { hostTab: agentTab },
  });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  for (const label of ["Agent", "Changes", "Agent"])
    await act(async () => {
      fireEvent.click(tab(viewer.container, label));
    });
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  assert.deepEqual(heard, ["host", "changes", "host"]);
});

test("while the host tab is current, a click on a frame selects the instance, and the host tab stays current", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "host",
    slots: { hostTab: agentTab },
  });
  const selection = viewer.container.querySelector<HTMLElement>(
    '[data-inspect-section="selection"]',
  );
  assert.ok(selection);
  // Inspect's body is hidden while the host tab shows, so the queries reach
  // into hidden content.
  const action = { name: "Action", hidden: true };
  assert.equal(within(selection).queryByRole("link", action), null);
  await viewer.clickInstance();
  assert.equal(
    within(selection).getByRole("link", action).getAttribute("href"),
    "/view/components/action/",
  );
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  assert.deepEqual(heard, []);
});

test("without a host tab, the panel and the dock hold no host tab", async (t) => {
  const viewer = await renderHostedViewer(t, { defaultSelection: home });
  assert.deepEqual(panel(viewer.container).tabs, ["Inspect", "Changes"]);
  assert.equal(
    viewer.container.querySelector('[data-mokly-slot="hostTab"]'),
    null,
  );
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Inspect", "Fit"]);
});

test("the host tab stays current through in-shell navigation", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    slots: { hostTab: agentTab },
  });
  await act(async () => {
    fireEvent.click(tab(viewer.container, "Agent"));
  });
  // A page's right panel follows a screen's, and both have the host tab.
  const row = viewer.container.querySelector(
    'a[data-nav-row][data-entry-id="guide"]',
  );
  assert.ok(row);
  await act(async () => {
    fireEvent.click(row);
    await flush();
  });
  assert.equal(row.getAttribute("aria-current"), "page");
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  assert.deepEqual(heard, ["host"]);
});

test("a link in the host tab's content stays the host's", async (t) => {
  const proposed: ViewerSelection[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    onSelectionChange: (selection) => proposed.push(selection),
    panelTab: "host",
    slots: { hostTab: agentTab },
  });
  // The window hears the click last: it reads whether the shell took the
  // link, and then keeps the test's document in place.
  const taken: boolean[] = [];
  const keep = (event: Event) => {
    taken.push(event.defaultPrevented);
    event.preventDefault();
  };
  window.addEventListener("click", keep);
  try {
    await act(async () => {
      fireEvent.click(
        within(viewer.container).getByRole("link", { name: "Open Action" }),
      );
      await flush();
    });
  } finally {
    window.removeEventListener("click", keep);
  }
  assert.deepEqual(taken, [false]);
  assert.deepEqual(proposed, []);
});

test("showPanel selects a tab as the reader does, and the host hears that the panel shows", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const shown: boolean[] = [];
  const ref = createRef<MoklyViewerHandle>();
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelShownChange: (next) => shown.push(next),
    onPanelTabChange: (next) => heard.push(next),
    ref,
    slots: { hostTab: agentTab },
  });
  // The wide layout shows the entry's panel.
  assert.deepEqual(shown, [true]);
  await act(async () => {
    ref.current?.showPanel("host");
    await flush();
  });
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  assert.deepEqual(heard, ["host"]);
  assert.deepEqual(shown, [true]);
});
