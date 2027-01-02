/**
 * Highlight components of a use case, whose first step's screen renders the
 * registered Action and whose second step's screen renders no component.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { createRef } from "react";

import type { MoklyViewerHandle } from "../src/host/types.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";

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
    fireEvent.change(picker, { target: { value: "step-1-mobile-light" } });
    await flush();
  });
  await act(flush);
  assert.equal(toggle.checked, false);
  assert.equal(toggle.disabled, true);
  within(viewer.container).getByText(
    "No registered components are used in this view.",
  );
});

test("in the compact layout the picked step stays when the Frames filter turns its view off, and its next view stays when the first comes back", async (t) => {
  const viewer = await renderHostedViewer(t, TOUR, "compact");
  const picker = within(viewer.container).getByRole<HTMLSelectElement>(
    "combobox",
    { name: "Frame" },
  );
  const toggle = async (name: string) => {
    await press(
      viewer.container.querySelector<HTMLInputElement>(
        `[data-frames-toggle="${name}"]`,
      )!,
    );
    await act(flush);
  };
  const names = () => [...picker.options].map(({ text }) => text);
  // Before any pick, the opening frame gives way in the same way.
  for (const name of ["desktop", "mobile", "mobile"]) await toggle(name);
  assert.equal(picker.value, "step-0-desktop-light");
  await toggle("desktop");
  await act(async () => {
    fireEvent.change(picker, { target: { value: "step-1-mobile-light" } });
    await flush();
  });
  await toggle("desktop");
  assert.deepEqual(names(), [
    "1 · Start · Mobile · Light",
    "1 · Start · Desktop · Light",
    "2 · Details · Mobile · Light",
    "2 · Details · Desktop · Light",
  ]);
  assert.equal(picker.value, "step-1-mobile-light");
  await toggle("mobile");
  assert.deepEqual(names(), ["1 · Start", "2 · Details"]);
  assert.equal(picker.value, "step-1-desktop-light");
  await toggle("mobile");
  assert.equal(picker.value, "step-1-desktop-light");
});

test("a view that the Frames filter turns off keeps its frame and its page, and a view that never showed loads none", async (t) => {
  const viewer = await renderHostedViewer(t, TOUR);
  const toggle = async (name: string) => {
    await press(
      viewer.container.querySelector<HTMLInputElement>(
        `[data-frames-toggle="${name}"]`,
      )!,
    );
    await act(flush);
  };
  const pages = () => [
    ...viewer.container.querySelectorAll<HTMLIFrameElement>("iframe"),
  ];
  assert.equal(pages().length, 2);
  await toggle("mobile");
  const both = pages();
  assert.equal(both.length, 4);
  await toggle("desktop");
  assert.equal(
    viewer.container.querySelectorAll(".mbk-canvas-cell:not([hidden])").length,
    2,
  );
  await toggle("desktop");
  assert.equal(
    pages().every((page, index) => page === both[index]),
    true,
  );
  assert.equal(viewer.mounts.length, 4);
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

for (const layout of ["full", "compact"] as const)
  test(`in the ${layout} layout a use case opens on its opening views and step again after a page or a document`, async (t) => {
    const ref = createRef<MoklyViewerHandle>();
    const viewer = await renderHostedViewer(t, { ...TOUR, ref }, layout);
    const select = async (screenPath: string) => {
      act(() => ref.current?.select({ screenPath }));
      await act(flush);
    };
    const checked = (name: string) =>
      viewer.container.querySelector<HTMLInputElement>(
        `[data-frames-toggle="${name}"]`,
      )?.checked;
    const picker = () =>
      within(viewer.container).queryByRole<HTMLSelectElement>("combobox", {
        name: "Frame",
      });
    const shown = () => ({
      desktop: checked("desktop"),
      mobile: checked("mobile"),
      step: picker()?.value,
    });
    const opening = shown();
    assert.deepEqual(
      opening,
      layout === "full"
        ? { desktop: true, mobile: false, step: undefined }
        : { desktop: false, mobile: true, step: "step-0-mobile-light" },
    );
    const other = layout === "full" ? "mobile" : "desktop";
    for (const between of ["guide", "product"]) {
      await press(
        viewer.container.querySelector<HTMLInputElement>(
          `[data-frames-toggle="${other}"]`,
        )!,
      );
      const control = picker();
      if (control)
        await act(async () => {
          fireEvent.change(control, {
            target: { value: "step-1-desktop-light" },
          });
          await flush();
        });
      const changed = shown();
      assert.equal(changed[other], true);
      assert.equal(changed.step, control ? "step-1-desktop-light" : undefined);
      await select(between);
      assert.equal(checked("desktop"), undefined);
      await select("tour");
      assert.deepEqual(shown(), opening, between);
    }
  });

test("a use case keeps its views while the window crosses the layout breakpoint and comes back", async (t) => {
  let compact = false;
  const listeners = new Set<() => void>();
  const viewer = await renderHostedViewer(t, TOUR, undefined, () =>
    t.mock.method(window, "matchMedia", (query: string) => ({
      get matches() {
        return query === NARROW_SHELL && compact;
      },
      addEventListener: (_type: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        listeners.delete(listener),
    })),
  );
  const toggle = (name: string) =>
    viewer.container.querySelector<HTMLInputElement>(
      `[data-frames-toggle="${name}"]`,
    )!;
  const shown = () => ["desktop", "mobile"].map((name) => toggle(name).checked);
  const cross = async (next: boolean) => {
    compact = next;
    await act(async () => {
      for (const listener of listeners) listener();
      await flush();
    });
  };
  await press(toggle("mobile"));
  assert.deepEqual(shown(), [true, true]);
  await cross(true);
  assert.deepEqual(shown(), [false, true]);
  await cross(false);
  assert.deepEqual(shown(), [true, true]);
});
