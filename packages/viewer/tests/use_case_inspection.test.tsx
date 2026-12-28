/**
 * Highlight components of a use case, whose first step's screen renders the
 * registered Action and whose second step's screen renders no component.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import {
  agentTab,
  HOME,
  press,
  renderHostedViewer,
  tab,
} from "./host_tab_fixture.js";
import { richDetails } from "./reader_unknown_fixtures.js";

const TOUR = { defaultSelection: { screenPath: "tour" } } as const;

function highlightSwitch(container: HTMLElement): HTMLInputElement {
  return within(container).getByRole<HTMLInputElement>("switch", {
    hidden: true,
    name: "Highlight components",
  });
}

test("a use case's highlight leaves its frames to the page in a host tab too, because a use case has no Inspect", async (t) => {
  const viewer = await renderHostedViewer(t, {
    ...TOUR,
    slots: { hostTabs: [agentTab] },
  });
  const toggle = highlightSwitch(viewer.container);
  assert.equal(toggle.disabled, false);
  await press(toggle);
  await act(flush);
  assert.equal(toggle.checked, true);
  await press(tab(viewer.container, "Agent"));
  await act(flush);
  assert.equal(toggle.checked, true);
  assert.deepEqual(
    viewer.mounts.map(({ highlight }) => highlight),
    [
      { keys: [], mode: "off" },
      { keys: [], mode: "off" },
    ],
  );
});

test("in the compact layout the switch follows the picked step, and a step without components ends the highlight and says why", async (t) => {
  const viewer = await renderHostedViewer(t, TOUR, "compact");
  const toggle = highlightSwitch(viewer.container);
  await press(toggle);
  await act(flush);
  assert.equal(toggle.checked, true);
  const picker = within(viewer.container).getByRole("combobox", {
    name: "Frame",
  });
  await act(async () => {
    fireEvent.change(picker, { target: { value: "step-1" } });
    await flush();
  });
  await act(flush);
  assert.equal(toggle.checked, false);
  assert.equal(toggle.disabled, true);
  within(viewer.container).getByText(
    "No registered components are used in this view.",
  );
});

test("two steps that show the same screen are both highlighted", async (t) => {
  const index = rawIndexFixture();
  const tour = index.useCases.find(({ path }) => path === "tour");
  assert.ok(tour);
  tour.steps = [
    { screenPath: HOME, title: "Start" },
    { screenPath: HOME, title: "Return" },
  ];
  const viewer = await renderHostedViewer(t, { ...TOUR, index });
  const read = () =>
    viewer.mounts.map(({ boundaryReads }) => boundaryReads > 0);
  assert.deepEqual(read(), [false, false]);
  await press(highlightSwitch(viewer.container));
  await act(flush);
  assert.deepEqual(read(), [true, true]);
});

test("one step without usage disables the switch and says why, although another step has components", async (t) => {
  const details = richDetails();
  const second = details.find(({ path }) => path === "product/browse/details");
  const views = second?.entries.flatMap(({ views }) => views) ?? [];
  assert.equal(views.length, 2);
  for (const view of views) view.usage = { status: "unavailable" };
  const viewer = await renderHostedViewer(t, {
    ...TOUR,
    detail: (path) => details.find((detail) => detail.path === path)!,
  });
  assert.equal(viewer.mounts.length, 2);
  assert.equal(highlightSwitch(viewer.container).disabled, true);
  within(viewer.container).getByText(
    "Component inspection is unavailable for this view.",
  );
});
