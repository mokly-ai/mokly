/**
 * The host's highlight beside a newer owner of the inspection: the highlight
 * that the inspection keeps is the one that draws, a pick replaces it at
 * `onPickStart` and not before, and a late call ends no newer owner.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { failingLists } from "./element_pick_start_fixture.js";
import { entryInstanceKey } from "./expected_keys.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";
import {
  follow,
  highlightBoth,
  highlightMobile,
  holdMode,
  twoFrames,
} from "./waiting_highlight_fixture.js";

const masks = () => document.querySelectorAll(".mbk-highlight-layer").length;

/** A viewer whose instance and element lists `hold` can keep waiting. */
async function componentsHost(t: Parameters<typeof elementHost>[0]) {
  const mounted = hostMount();
  const hold: { instances?: Promise<void>; elements?: Promise<void> } = {};
  let measured = 0;
  mounted.listInstanceBoundaries = async () => {
    await hold.instances;
    return [
      {
        key: entryInstanceKey("action"),
        ranges: [{ id: "r-0", boxes: [visibleBox] }],
      },
    ];
  };
  mounted.listElementBoundaries = async (elements) => {
    measured += 1;
    await hold.elements;
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  const press = () =>
    act(async () => {
      fireEvent.click(toggle);
      await flush();
    });
  return { hold, host, measured: () => measured, mounted, press, toggle };
}

test("Highlight components that takes over from a shown host highlight draws alone", async (t) => {
  const { host, press, toggle } = await componentsHost(t);
  await act(() => host.handle().highlightInstances([host.instance]));
  assert.equal(masks(), 1);
  await press();
  await settle();
  assert.equal(toggle.checked, true);
  assert.equal(masks(), 1);
  await press();
  await settle();
  assert.equal(masks(), 0);
});

test("a host highlight that Highlight components replaces while it measures leaves the switch on", async (t) => {
  const { hold, host, press, toggle } = await componentsHost(t);
  const answer = deferred<void>();
  hold.instances = answer.promise;
  const outcome = await follow(() =>
    host.handle().highlightInstances([host.instance]),
  );
  assert.equal(outcome(), "pending");
  await press();
  answer.resolve();
  await settle();
  assert.equal(outcome(), "disposed");
  assert.equal(toggle.checked, true);
  assert.equal(masks(), 1);
});

test("an element highlight that Highlight components replaces before it shows rejects at once and draws nothing", async (t) => {
  const { hold, host, measured, mounted, press, toggle } =
    await componentsHost(t);
  const answer = deferred<void>();
  mounted.highlight = async () => {
    // The frame lists its layers again while its mode turns off.
    if (measured() !== 1) return;
    hold.elements = answer.promise;
    host.emit({ type: "layers" });
  };
  const outcome = await follow(() =>
    host.handle().highlightElements([host.element]),
  );
  await settle();
  assert.deepEqual([outcome(), measured()], ["pending", 2]);
  await press();
  assert.equal(outcome(), "disposed");
  answer.resolve();
  await settle();
  assert.equal(toggle.checked, true);
  assert.equal(masks(), 1);
});

test("new usage of the shown frame of a waiting highlight brings the shown highlight back", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightMobile);
  holdMode(desktop, "highlight");
  const outcome = await follow(() => highlightBoth(host));
  await settle();
  host.update(readyUpdate(), "mobile");
  await settle();
  assert.equal(outcome(), "disposed");
  assert.equal(masks(), 1);
  assert.equal(mobile.calls.at(-1), "highlight");
  assert.equal(
    host.registry().inspection.getSnapshot().active?.kind,
    "highlight",
  );
});

test("a highlight whose clear gave way to a failed highlight draws again", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightMobile);
  const off = holdMode(mobile, "off");
  const cleared = await follow(() => host.handle().highlightInstances([]));
  assert.equal(cleared(), "pending");
  assert.equal(masks(), 0);
  desktop.mounted.highlight = async (_keys, mode) => {
    if (mode === "highlight") throw new FrameError("limit");
  };
  const failed = await follow(() => highlightBoth(host));
  off.resolve();
  await settle();
  assert.equal(cleared(), "disposed");
  assert.notEqual(failed(), "shown");
  assert.equal(mobile.calls.at(-1), "highlight");
  assert.equal(masks(), 1);
});

test("an instance pick that new usage ends while it measures keeps the highlight before it", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightMobile);
  const answer = deferred<void>();
  desktop.mounted.listInstanceBoundaries = async () => {
    await answer.promise;
    return [];
  };
  const outcome = await follow(() => host.handle().startPick());
  await settle();
  assert.equal(mobile.calls.at(-1), "pick");
  assert.equal(outcome(), "pending");
  host.update(readyUpdate());
  await settle();
  assert.equal(outcome(), "disposed");
  assert.deepEqual(host.picks, []);
  assert.equal(mobile.calls.at(-1), "highlight");
  assert.equal(masks(), 1);
  answer.resolve();
  await settle();
  assert.equal(masks(), 1);
});

test("a late start of a frame that a failed element pick left cannot end the highlight that comes back", async (t) => {
  const desktop = failingLists(2);
  const mobile = failingLists(1);
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(() => highlightMobile(host));
  const start = deferred<void>();
  desktop.mounted.pickElements = async (active) => {
    if (active) await start.promise;
  };
  const back = holdMode(mobile, "highlight");
  const outcome = await follow(() => host.handle().startPick("element"));
  await settle();
  host.emit({ type: "layers" });
  await settle();
  // The pick failed, and the frame did not answer its highlight yet.
  assert.equal(outcome(), "pending");
  start.resolve();
  await settle();
  back.resolve();
  await settle();
  assert.equal(outcome(), "unavailable");
  assert.equal(
    host.registry().inspection.getSnapshot().active?.kind,
    "highlight",
  );
  assert.equal(mobile.calls.at(-1), "highlight");
});

test("a clear of the host waits until the shown frames stopped the element pick that it ends", async (t) => {
  const mount = recordingMount();
  const stop = deferred<void>();
  mount.mounted.pickElements = async (active) => {
    if (!active) await stop.promise;
  };
  const host = await usageUpdateHost(t, mount.mounted);
  await act(() => host.handle().startPick("element"));
  const outcome = await follow(() => host.handle().highlightInstances([]));
  await settle();
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  assert.equal(outcome(), "pending");
  stop.resolve();
  await settle();
  assert.equal(outcome(), "shown");
});

test("the frames of an element pick outline their elements from onPickStart on", async (t) => {
  const host = await usageUpdateHost(t, recordingMount().mounted);
  const { elements } = host.registry();
  const [session] = host.registry().values();
  assert.ok(session);
  const atStart: boolean[] = [];
  const record = host.picks.push.bind(host.picks);
  host.picks.push = (...events) => {
    if (events.includes("start")) atStart.push(elements.picksElements(session));
    return record(...events);
  };
  await act(() => host.handle().startPick("element"));
  assert.deepEqual(atStart, [true]);
});
