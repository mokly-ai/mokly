/**
 * The takeover of a host pick by another owner at the moments when the
 * pick's claim changes hands: during the pick's own restore after new usage,
 * inside a frame request, and when an older pick ended already.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

type Host = Awaited<ReturnType<typeof usageUpdateHost>>;

const clear = (host: Host) => host.handle().highlightInstances([]);
const highlightComponents = async (host: Host) =>
  void host.registry().inspection.claim("workspace");

for (const [owner, take] of [
  ["a clear", clear],
  ["Highlight components", highlightComponents],
] as const) {
  test(`${owner} during the failure of a pick's restore ends the pick once with cancelled`, async (t) => {
    const mount = recordingMount();
    const host = await usageUpdateHost(t, mount.mounted);
    await act(() => host.handle().startPick());
    let refused = false;
    let taken: Promise<unknown> | undefined;
    mount.mounted.highlight = async (_keys, mode) => {
      if (mode === "pick" && !refused) {
        refused = true;
        throw new FrameError("limit");
      }
      if (refused && !taken) taken = Promise.resolve().then(() => take(host));
    };
    host.update(readyUpdate());
    await settle();
    assert.ok(taken);
    await taken;
    assert.deepEqual(host.heard, ["start", { reason: "cancelled" }]);
    await act(() => host.handle().startPick());
    assert.equal(host.heard.at(-1), "start");
  });

  test(`${owner} inside the first request of a pick's restore ends the pick once with cancelled`, async (t) => {
    const mount = recordingMount();
    const host = await usageUpdateHost(t, mount.mounted);
    await act(() => host.handle().startPick());
    const answers: Promise<unknown>[] = [];
    let taking = false;
    const modes: string[] = [];
    mount.mounted.highlight = async (_keys, mode) => {
      modes.push(mode);
      if (taking) return;
      taking = true;
      answers.push(take(host));
    };
    host.update(readyUpdate());
    await settle();
    assert.equal(answers.length, 1);
    await Promise.all(answers);
    assert.deepEqual(host.heard, ["start", { reason: "cancelled" }]);
    assert.equal(modes.includes("pick"), false);
  });
}

test("a clear whose claim ends the pick keeps the pick that the host starts at that end", async (t) => {
  const host = await usageUpdateHost(t, recordingMount().mounted);
  await act(() => host.handle().startPick());
  const { inspection } = host.registry();
  let next: Promise<unknown> | undefined;
  const unsubscribe = inspection.subscribe(() => {
    unsubscribe();
    host.handle().cancelPick();
    next = host
      .handle()
      .startPick()
      .catch((error: unknown) => error);
  });
  await act(() => clear(host).catch(() => undefined));
  assert.equal(await next, undefined);
  assert.deepEqual(host.heard, ["start", { reason: "cancelled" }, "start"]);
});

test("a clear inside the stop of an element pick waits until the frame stopped the pick", async (t) => {
  const mount = recordingMount();
  const stop = deferred<void>();
  const host = await usageUpdateHost(t, mount.mounted);
  await act(() => host.handle().startPick("element"));
  let clearing = false;
  let outcome = "pending";
  mount.mounted.pickElements = (active) => {
    if (active) return Promise.resolve();
    if (!clearing) {
      clearing = true;
      clear(host).then(
        () => (outcome = "cleared"),
        (error: unknown) => (outcome = String(error)),
      );
    }
    return stop.promise;
  };
  const outer = clear(host).catch(() => undefined);
  await settle();
  assert.equal(outcome, "pending");
  stop.resolve();
  await settle();
  assert.equal(outcome, "cleared");
  await outer;
});
