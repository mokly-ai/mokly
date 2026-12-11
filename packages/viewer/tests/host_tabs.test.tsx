import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { ViewerHostTab, ViewerPanelTab } from "../src/host/types.js";

import {
  agentTab,
  dock,
  HOME,
  panel,
  panelWidth,
  renderHostedViewer,
  reviewTab,
  tab,
  type HostProps,
} from "./host_tab_fixture.js";

const home = { screenPath: HOME, viewport: "desktop" } as const;

/** The words of the warning for a host tab that the panel leaves out. */
const leftOut = (id: string) =>
  `Mokly viewer: the host tab "${id}" is left out, because an earlier tab of the right panel has this id.`;

test("two host tabs follow Browse, Inspect and Changes in the host's order, and each body holds its own content in a hostTab slot", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab: "review",
    slots: { hostTabs: [reviewTab, agentTab] },
  });
  const shown = panel(viewer.container);
  assert.deepEqual(shown.tabs, [
    "Browse",
    "Inspect",
    "Changes",
    "Review",
    "Agent",
  ]);
  assert.deepEqual(shown.selected, ["Review"]);
  // Each tab names its body, which its id names in return.
  const bodies = (["Review", "Agent"] as const).map((name) => {
    const control = tab(viewer.container, name);
    const body = document.getElementById(
      control.getAttribute("aria-controls") ?? "",
    );
    if (!body) throw new Error(`No body of ${name}`);
    const slots = body.querySelectorAll(":scope > [data-mokly-slot]");
    return [
      name,
      body.getAttribute("role"),
      body.getAttribute("aria-labelledby") === control.id,
      body.hidden,
      [...slots].map((slot) => slot.getAttribute("data-mokly-slot")),
      body.textContent,
    ];
  });
  assert.deepEqual(bodies, [
    ["Review", "tabpanel", true, false, ["hostTab"], "Review panel"],
    ["Agent", "tabpanel", true, true, ["hostTab"], "Agent panel Open Action"],
  ]);
  // The dock names the current host tab by its own glyph and label.
  assert.deepEqual(dock(viewer.container), ["Catalogue", "Review", "Fit"]);
  assert.equal(
    viewer.container.querySelectorAll("[data-dock-control] [data-review-glyph]")
      .length,
    1,
  );
});

test("two host tabs whose ids differ only in an unmatched UTF-16 code unit each name their own body, and the entry stays open", async (t) => {
  // Each id holds a lone surrogate, which no UTF-8 text can hold.
  const high: ViewerHostTab = {
    id: "agent\uD800",
    label: "High",
    icon: <svg />,
    content: <p>High panel</p>,
  };
  const low: ViewerHostTab = {
    id: "agent\uDC00",
    label: "Low",
    icon: <svg />,
    content: <p>Low panel</p>,
  };
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab: low.id,
    slots: { hostTabs: [high, low] },
  });
  // A load failure replaces the whole shell with an alert.
  assert.deepEqual(
    within(viewer.container)
      .queryAllByRole("alert")
      .map((alert) => alert.textContent),
    [],
  );
  const shown = panel(viewer.container);
  assert.deepEqual(shown.tabs, ["Browse", "Inspect", "Changes", "High", "Low"]);
  assert.deepEqual(shown.selected, ["Low"]);
  const bodies = (["High", "Low"] as const).map((name) => {
    const control = tab(viewer.container, name);
    const body = document.getElementById(
      control.getAttribute("aria-controls") ?? "",
    );
    return [
      name,
      body?.getAttribute("aria-labelledby") === control.id,
      body?.hidden,
      body?.textContent,
    ];
  });
  assert.deepEqual(bodies, [
    ["High", true, true, "High panel"],
    ["Low", true, false, "Low panel"],
  ]);
});

test("panelTab names each host tab and each tab of the shell", async (t) => {
  const props = (panelTab: ViewerPanelTab): HostProps => ({
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab,
    slots: { hostTabs: [agentTab, reviewTab] },
  });
  const viewer = await renderHostedViewer(t, props("browse"));
  const selected: string[] = [];
  for (const value of ["agent", "changes", "review", "inspect", "browse"]) {
    await viewer.rerender(props(value));
    selected.push(...panel(viewer.container).selected.map(String));
  }
  assert.deepEqual(selected, [
    "Agent",
    "Changes",
    "Review",
    "Inspect",
    "Browse",
  ]);
});

test("without panelTab, onPanelTabChange gives the id of each host tab that the reader chooses", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    slots: { hostTabs: [agentTab, reviewTab] },
  });
  for (const label of ["Review", "Agent", "Inspect", "Review"])
    await act(async () => {
      fireEvent.click(tab(viewer.container, label));
    });
  assert.deepEqual(heard, ["review", "agent", "inspect", "review"]);
  assert.deepEqual(panel(viewer.container).selected, ["Review"]);
});

test("a host that names one host tab hears the reader's choice of the other, and the panel keeps the named tab", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "agent",
    slots: { hostTabs: [agentTab, reviewTab] },
  });
  await act(async () => {
    fireEvent.click(tab(viewer.container, "Review"));
  });
  assert.deepEqual(heard, ["review"]);
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
});

test("the root gives the right panel the width of the current host tab, and a host tab without a width leaves the panel at Inspect's width", async (t) => {
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    slots: {
      hostTabs: [
        { ...agentTab, width: 440 },
        { ...reviewTab, width: 380 },
        { ...reviewTab, id: "notes", label: "Notes" },
      ],
    },
  });
  const widths = [panelWidth(viewer.container)];
  for (const label of [
    "Agent",
    "Review",
    "Changes",
    "Review",
    "Notes",
    "Agent",
  ]) {
    await act(async () => {
      fireEvent.click(tab(viewer.container, label));
    });
    widths.push(panelWidth(viewer.container));
  }
  assert.deepEqual(widths, ["", "440px", "380px", "", "380px", "", "440px"]);
});

test("while the second host tab is current, a click on a frame selects the instance, and that host tab stays current", async (t) => {
  const heard: ViewerPanelTab[] = [];
  const viewer = await renderHostedViewer(t, {
    defaultSelection: home,
    onPanelTabChange: (next) => heard.push(next),
    panelTab: "review",
    slots: { hostTabs: [agentTab, reviewTab] },
  });
  const selection = viewer.container.querySelector<HTMLElement>(
    '[data-inspect-section="selection"]',
  );
  assert.ok(selection);
  const action = { name: "Action", hidden: true };
  assert.equal(within(selection).queryByRole("link", action), null);
  await viewer.clickInstance();
  assert.equal(
    within(selection).getByRole("link", action).getAttribute("href"),
    "/view/components/action/",
  );
  assert.deepEqual(panel(viewer.container).selected, ["Review"]);
  assert.deepEqual(heard, []);
});

test("a host tab with a tab's id of the shell or an earlier host tab's id is left out, with one warning for each such id", async (t) => {
  const warn = t.mock.method(console, "warn", () => undefined);
  const hostTabs: ViewerHostTab[] = [
    agentTab,
    { ...reviewTab, id: "inspect", label: "Mine" },
    { ...reviewTab, id: "agent", label: "Agent again" },
    reviewTab,
    { ...reviewTab, id: "agent", label: "Agent once more" },
    { ...reviewTab, id: "changes", label: "Diff" },
  ];
  const props = (panelTab: ViewerPanelTab): HostProps => ({
    defaultSelection: home,
    onPanelTabChange: () => undefined,
    panelTab,
    slots: { hostTabs },
  });
  const viewer = await renderHostedViewer(t, props("agent"));
  assert.deepEqual(panel(viewer.container).tabs, [
    "Browse",
    "Inspect",
    "Changes",
    "Agent",
    "Review",
  ]);
  // The first tab with an id wins.
  assert.deepEqual(panel(viewer.container).selected, ["Agent"]);
  await viewer.rerender(props("inspect"));
  assert.deepEqual(panel(viewer.container).selected, ["Inspect"]);
  await viewer.rerender({
    ...props("inspect"),
    slots: { hostTabs: [...hostTabs] },
  });
  assert.deepEqual(
    warn.mock.calls.map((call) => call.arguments),
    [[leftOut("inspect")], [leftOut("agent")], [leftOut("changes")]],
  );
});
