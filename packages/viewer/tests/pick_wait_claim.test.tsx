/**
 * A host pick that waits for the usage of a shown frame holds the pick's
 * claim from its call on, so it follows every end rule of a pick: a cancel
 * during the wait ends it before it takes any frame, another owner's claim
 * ends it, and a cancel clears an earlier host highlight.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { InstanceRef } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import { screenPath, usage } from "./frame_element_host_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

/** The Action instance of the Desktop frame. */
const instance: InstanceRef = {
  screenPath,
  viewport: "desktop",
  colorScheme: "light",
  key: usage.instances[0]!.key,
};

/** The pick mode that a target puts a frame in. */
const PICK_MODE = { instance: "pick", element: "pick:true" } as const;

/** A Desktop frame with ready usage and a Mobile frame whose usage waits. */
async function waitingHost(t: TestContext) {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const host = await usageUpdateHost(t, desktop.mounted, {
    mobile: { mounted: mobile.mounted },
  });
  host.update({ status: "pending" }, "mobile");
  await act(flush);
  desktop.calls.length = 0;
  mobile.calls.length = 0;
  return { desktop, host, mobile };
}

for (const target of ["instance", "element"] as const)
  test(`a ${target} pick that the host cancels while it waits for usage takes no frame or claim when the usage arrives, and a fresh pick starts`, async (t) => {
    const { desktop, host, mobile } = await waitingHost(t);
    let outcome: "started" | "failed" | undefined;
    const pick = host
      .handle()
      .startPick(target)
      .then(
        () => (outcome = "started"),
        () => (outcome = "failed"),
      );
    host.handle().cancelPick();
    await act(async () => {
      await pick;
    });
    assert.equal(outcome, "failed");

    host.update(readyUpdate(), "mobile");
    await act(flush);
    assert.deepEqual(host.picks, []);
    assert.equal(desktop.calls.includes(PICK_MODE[target]), false);
    assert.equal(mobile.calls.includes(PICK_MODE[target]), false);

    // A fresh instance pick finds no claim left of the cancelled pick.
    await act(() => host.handle().startPick("instance"));
    assert.deepEqual(host.picks, ["start"]);
    assert.equal(desktop.calls.includes("pick"), true);
    assert.deepEqual(host.errors, []);
  });

for (const target of ["instance", "element"] as const)
  test(`another owner's claim during the wait ends a waiting ${target} pick, and the usage that arrives later takes no frame`, async (t) => {
    const { desktop, host, mobile } = await waitingHost(t);
    let outcome: "started" | "failed" | undefined;
    void host
      .handle()
      .startPick(target)
      .then(
        () => (outcome = "started"),
        () => (outcome = "failed"),
      );
    await act(flush);
    await act(() => host.handle().highlightInstance(instance));
    await act(flush);
    // The pick never started, so it rejects and sends no end.
    assert.equal(outcome, "failed");
    assert.deepEqual(host.picks, []);

    host.update(readyUpdate(), "mobile");
    await act(flush);
    assert.equal(desktop.calls.includes(PICK_MODE[target]), false);
    assert.equal(mobile.calls.includes(PICK_MODE[target]), false);
    assert.equal(desktop.calls.includes("highlight"), true);
  });

for (const target of ["instance", "element"] as const)
  test(`a cancel of a ${target} pick that waits for usage clears an earlier host highlight`, async (t) => {
    const { desktop, host } = await waitingHost(t);
    await act(() => host.handle().highlightInstance(instance));
    assert.deepEqual(desktop.calls, ["highlight"]);
    const pick = host
      .handle()
      .startPick(target)
      .catch(() => undefined);
    await act(flush);
    desktop.calls.length = 0;
    host.handle().cancelPick();
    await act(async () => {
      await pick;
      await flush();
    });
    assert.equal(desktop.calls.includes("off"), true);
    assert.deepEqual(host.errors, []);
  });

/** A promise that the test settles, with a record of its call. */
function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { open, promise };
}

/** The outcome of a host call, read after the test lets it settle. */
function outcomeOf(call: Promise<unknown>) {
  const outcome: { value?: "resolved" | string } = {};
  call.then(
    () => (outcome.value = "resolved"),
    (error: { code?: string }) => (outcome.value = error.code ?? "rejected"),
  );
  return outcome;
}

test("a host highlight that takes over a waiting instance pick ends at a usage update of its frame while its response waits", async (t) => {
  const { desktop, host } = await waitingHost(t);
  const pick = host
    .handle()
    .startPick("instance")
    .catch(() => undefined);
  await act(flush);
  const response = gate();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    await response.promise;
  };
  const highlight = outcomeOf(host.handle().highlightInstance(instance));
  await act(async () => {
    await pick;
    await flush();
  });
  host.update(readyUpdate());
  await act(flush);
  response.open();
  await act(flush);
  assert.equal(highlight.value, "disposed");
});

test("after a cancel of a waiting instance pick, an error event of its other frame leaves a later host highlight alone", async (t) => {
  const { desktop, host } = await waitingHost(t);
  const pick = host
    .handle()
    .startPick("instance")
    .catch(() => undefined);
  await act(flush);
  host.handle().cancelPick();
  await act(async () => {
    await pick;
    await flush();
  });
  await act(() => host.handle().highlightInstance(instance));
  desktop.calls.length = 0;
  host.emit({ type: "error", code: "timeout" }, "mobile");
  await act(flush);
  assert.deepEqual(host.errors, []);
  assert.equal(desktop.calls.includes("off"), false);
});

test("a host element highlight that measures while a waiting instance pick gets its usage ends at a usage update of its frame", async (t) => {
  const { desktop, host } = await waitingHost(t);
  const pick = host
    .handle()
    .startPick("instance")
    .catch(() => undefined);
  await act(flush);
  const measured = gate();
  const boundaries = desktop.mounted.listElementBoundaries;
  desktop.mounted.listElementBoundaries = async (...args) => {
    await measured.promise;
    return boundaries(...args);
  };
  const response = gate();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    if (mode === "off") await response.promise;
  };
  const highlight = outcomeOf(host.handle().highlightElements([host.element]));
  host.update(readyUpdate(), "mobile");
  await act(flush);
  measured.open();
  await act(async () => {
    await pick;
    await flush();
  });
  host.update(readyUpdate());
  await act(flush);
  response.open();
  await act(flush);
  assert.equal(highlight.value, "disposed");
});
