import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type {
  ViewerHostTab,
  ViewerPanelTab,
  ViewerSelection,
} from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  agentTab,
  dock,
  HOME,
  panel,
  panelWidth,
  renderHostedViewer,
  tab,
  type HostProps,
} from "./host_tab_fixture.js";

const home = { screenPath: HOME, viewport: "desktop" } as const;

test("the host tab follows Browse, Inspect and Changes, and panelTab shows its content in the hostTab slot", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "agent",
    slots: { hostTabs: [agentTab] },
  });
  const shown = panel(viewer.container);
  assert.deepEqual(shown.tabs, ["Browse", "Inspect", "Changes", "Agent"]);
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
  assert.deepEqual(heard, []);
});

test("a host that names the tab hears the reader's choice, and the panel shows the tab that it passes", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const props = {
    defaultSelection: home,
    onPanelTabChange: (next: ViewerPanelTab) => heard.push(next),
    slots: { hostTabs: [agentTab] },
  };
  const viewer = await renderHostedViewer(t, { ...props, panelTab: "agent" });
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
    panelTab: "history",
    slots: { hostTabs: [agentTab] },
  });
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
});

test("without panelTab the viewer keeps the tab and reports each change", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    slots: { hostTabs: [agentTab] },
  });
  // A full page load opens the Browse tab.
  assert.deepEqual(panel(viewer.container).selected, ["Browse"]);
  for (const label of ["Agent", "Changes", "Agent"])
    await act(async () => {
      fireEvent.click(tab(viewer.container, label));
    });
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  assert.deepEqual(heard, ["agent", "changes", "agent"]);
});

test("while the host tab is current, a click on a frame selects the instance, and the host tab stays current", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "agent",
    slots: { hostTabs: [agentTab] },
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
  assert.deepEqual(panel(viewer.container).tabs, [
    "Browse",
    "Inspect",
    "Changes",
  ]);
  assert.equal(
    viewer.container.querySelector('[data-mokly-slot="hostTab"]'),
    null,
  );
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Browse", "Fit"]);
});

test("while the host tab is current, the root gives the right panel the tab's width, and Inspect and Changes keep their own", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    slots: { hostTabs: [{ ...agentTab, width: 440 }] },
  });
  const widths = [panelWidth(viewer.container)];
  for (const label of ["Agent", "Changes", "Agent", "Inspect"]) {
    await act(async () => {
      fireEvent.click(tab(viewer.container, label));
    });
    widths.push(panelWidth(viewer.container));
  }
  assert.deepEqual(widths, ["", "440px", "", "440px", ""]);
});

test("the root gives the right panel each width that the host tab takes, and a host tab without a positive finite width leaves the panel at Inspect's width", async (t) => {
  const props = (hostTab: ViewerHostTab): HostProps => ({
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab: "agent",
    slots: { hostTabs: [hostTab] },
  });
  const viewer = await renderHostedViewer(
    t,
    props({ ...agentTab, width: 440 }),
  );
  assert.equal(panelWidth(viewer.container), "440px");
  await viewer.rerender(props({ ...agentTab, width: 400 }));
  assert.equal(panelWidth(viewer.container), "400px");
  for (const hostTab of [
    agentTab,
    { ...agentTab, width: 0 },
    { ...agentTab, width: Number.POSITIVE_INFINITY },
  ]) {
    await viewer.rerender(props(hostTab));
    assert.equal(panelWidth(viewer.container), "", String(hostTab.width));
  }
});

test("the host tab stays current through in-shell navigation", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    slots: { hostTabs: [agentTab] },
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
  assert.deepEqual(heard, ["agent"]);
});

test("a link in the host tab's content stays the host's", async (t) => {
  const proposed: ViewerSelection[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    onSelectionChange: (selection) => proposed.push(selection),
    panelTab: "agent",
    slots: { hostTabs: [agentTab] },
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
