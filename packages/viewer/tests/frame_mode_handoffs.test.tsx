/**
 * The moment at which one owner of the frames gives way to the next: a host
 * callback, a focus listener, or a late answer that comes in between leaves
 * one owner, and a highlight that drew.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { componentsHost, masks } from "./components_switch_fixture.js";
import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { recordingMount, usageUpdateHost } from "./usage_update_harness.js";
import {
  follow,
  highlightBoth,
  highlightMobile,
  holdMode,
  twoFrames,
} from "./waiting_highlight_fixture.js";

test("Highlight components that a host's onPickEnd turns on inside a new highlight stays on", async (t) => {
  const { host, toggle } = await componentsHost(t);
  await act(() => host.handle().startPick());
  const record = host.picks.push.bind(host.picks);
  host.picks.push = (...events) => {
    const length = record(...events);
    if (events[0] !== "start") fireEvent.click(toggle);
    return length;
  };
  const outcome = await follow(() =>
    host.handle().highlightInstances([host.instance]),
  );
  await settle();
  assert.equal(outcome(), "disposed");
  assert.equal(toggle.checked, true);
});

test("Highlight components that cannot measure gives the host highlight before it back", async (t) => {
  const { host, mounted, press, toggle } = await componentsHost(t);
  await act(() => host.handle().highlightElements([host.element]));
  assert.equal(masks(), 1);
  mounted.listInstanceBoundaries = async () => {
    throw new FrameError("limit");
  };
  await press();
  await settle();
  assert.equal(toggle.checked, false);
  assert.equal(masks(), 1);
});

/** How many turns of the microtask queue a race of two answers can take. */
const TURNS = Array.from({ length: 12 }, (_value, turns) => turns);

async function turnsOf(count: number) {
  for (let turn = 0; turn < count; turn += 1) await Promise.resolve();
}

for (const count of TURNS)
  test(`a newer highlight that fails ${count} turns after the frames answered brings back a highlight that drew`, async (t) => {
    const { desktop, host } = await twoFrames(t, highlightMobile);
    const { highlightModes } = host.registry().inspection;
    const held = holdMode(desktop, "highlight");
    const older = await follow(() =>
      host.handle().highlightInstance({
        screenPath: host.element.screenPath,
        viewport: "desktop",
        colorScheme: "light",
        key: entryInstanceKey("action"),
      }),
    );
    let newer: Promise<void> | undefined;
    await act(async () => {
      held.resolve();
      await turnsOf(count);
      t.mock.method(highlightModes, "present", async () => {
        throw new FrameError("limit");
      });
      newer = assert.rejects(highlightMobile(host));
      await flush();
    });
    await settle();
    await newer;
    assert.notEqual(older(), "pending");
    assert.equal(masks(), 1);
  });

test("a frame whose start ends the element pick keeps the next frame from starting", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, async () => {});
  let highlighted: Promise<void> | undefined;
  desktop.mounted.pickElements = async (active) => {
    if (active) highlighted = highlightBoth(host);
  };
  const outcome = await follow(() => host.handle().startPick("element"));
  await act(() => highlighted!);
  assert.equal(outcome(), "disposed");
  assert.equal(mobile.calls.includes("pick:true"), false);
});

test("a listener of the focus that a starting element pick moves can cancel the pick before it starts", async (t) => {
  const host = await usageUpdateHost(t, recordingMount().mounted);
  const cancel = () => host.handle().cancelPick();
  document.addEventListener("focusin", cancel, { once: true });
  const outcome = await follow(() => host.handle().startPick("element"));
  await settle();
  assert.equal(outcome(), "disposed");
  assert.deepEqual(host.picks, []);
});

for (const count of TURNS)
  test(`an element pick whose only frame fails its list ${count} turns after its start never stays active`, async (t) => {
    const list = deferred<void>();
    const mount = recordingMount(async (call) => {
      if (call === 2) await list.promise;
    });
    const start = deferred<void>();
    mount.mounted.pickElements = async (active) => {
      if (active) await start.promise;
    };
    const host = await usageUpdateHost(t, mount.mounted);
    const outcome = await follow(() => host.handle().startPick("element"));
    host.emit({ type: "layers" });
    await act(async () => {
      start.resolve();
      await turnsOf(count);
      list.reject(new FrameError("invalid-message"));
      await flush();
    });
    await settle();
    // A pick that started before the news ends with its event.
    assert.deepEqual(
      host.picks,
      outcome() === "shown" ? ["start", { reason: "evidence" }] : [],
    );
    assert.notEqual(outcome(), "pending");
  });
