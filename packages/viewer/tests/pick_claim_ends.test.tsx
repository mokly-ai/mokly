/**
 * Another inspection owner ends a host pick of either target once with
 * `cancelled`, at that owner's call, and a change of source ends it once with
 * `source-change`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { MoklyViewerHandle } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { instanceKey } from "./frame_inspection_fixture.js";

type Host = Awaited<ReturnType<typeof elementHost>>;

/** A desktop mount whose instance and element lists answer with a box. */
function listedMount() {
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => [
    {
      key: instanceKey("action"),
      ranges: [{ id: "r-0", boxes: [visibleBox] }],
    },
  ];
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  return mounted;
}

/** Call an owner and read the pick events before its promise settles. */
async function takeOver(
  host: Host,
  call: (handle: MoklyViewerHandle) => Promise<void>,
): Promise<readonly unknown[]> {
  let atCall: readonly unknown[] = [];
  await act(async () => {
    const pending = call(host.handle());
    atCall = [...host.picks];
    await pending;
  });
  return atCall;
}

const INSTANCE_OWNERS = [
  {
    owner: "highlightInstances",
    call: (handle: MoklyViewerHandle, host: Host) =>
      handle.highlightInstances([host.instance]),
  },
  {
    owner: "a clear with highlightInstances",
    call: (handle: MoklyViewerHandle) => handle.highlightInstances([]),
  },
] as const;

for (const { owner, call } of INSTANCE_OWNERS)
  test(`${owner} ends an active instance pick once with cancelled at its call`, async (t) => {
    const host = await elementHost(t, { mounted: listedMount() });
    await act(() => host.handle().startPick());
    const atCall = await takeOver(host, (handle) => call(handle, host));
    await act(flush);
    assert.deepEqual(atCall, ["start", { reason: "cancelled" }], owner);
    assert.deepEqual(host.picks, ["start", { reason: "cancelled" }], owner);
    assert.deepEqual(host.errors, [], owner);
  });

test("a highlight that rejects before it takes the claim keeps the active instance pick", async (t) => {
  const host = await elementHost(t, { mounted: listedMount() });
  await act(() => host.handle().startPick());
  const missing = { ...host.instance, key: "f".repeat(64) };
  await act(async () => {
    await assert.rejects(host.handle().highlightInstances([missing]), {
      message: "This instance is unavailable in the current view.",
    });
  });
  await act(flush);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});

test("highlightInstances ends an active element pick once with cancelled at its call", async (t) => {
  const host = await elementHost(t, { mounted: listedMount() });
  await act(() => host.handle().startPick("element"));
  const atCall = await takeOver(host, (handle) =>
    handle.highlightInstances([host.instance]),
  );
  await act(flush);
  assert.deepEqual(atCall, ["start", { reason: "cancelled" }]);
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  assert.deepEqual(host.errors, []);
});

test("highlightElements ends an active instance pick once with cancelled", async (t) => {
  const host = await elementHost(t, { mounted: listedMount() });
  await act(() => host.handle().startPick());
  await act(() => host.handle().highlightElements([host.element]));
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  assert.deepEqual(host.errors, []);
});

test("turning on Highlight components ends an active instance pick once with cancelled and keeps Highlight components on", async (t) => {
  const host = await elementHost(t, { mounted: listedMount() });
  fireEvent.click(host.rendered.getByRole("tab", { name: "Browse" }));
  await act(flush);
  await act(() => host.handle().startPick());
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  await act(async () => {
    fireEvent.click(toggle);
    await flush();
  });
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  assert.equal(toggle.checked, true);
  assert.deepEqual(host.errors, []);
});

test("a host that starts a pick again inside the onPickEnd of another owner's claim gets the new pick", async (t) => {
  const host = await elementHost(t, { mounted: listedMount() });
  await act(() => host.handle().startPick());
  // The fixture's onPickEnd records each end with `picks.push`, so this host
  // starts a pick again inside the onPickEnd of the first cancelled end.
  let again: Promise<void> | undefined;
  const record = host.picks.push.bind(host.picks);
  host.picks.push = (...ends) => {
    const length = record(...ends);
    if (
      !again &&
      ends.some((end) => end !== "start" && end.reason === "cancelled")
    )
      again = host.handle().startPick();
    return length;
  };
  await act(async () => {
    // The new pick takes the claim from the highlight.
    await assert.rejects(host.handle().highlightInstances([host.instance]), {
      code: "disposed",
    });
  });
  assert.ok(again);
  const newPick = again;
  await act(async () => {
    await assert.doesNotReject(newPick);
  });
  // A copy leaves out the wrapped `push`.
  assert.deepEqual(
    [...host.picks],
    ["start", { reason: "cancelled" }, "start"],
  );
  assert.deepEqual(host.errors, []);
});

for (const target of ["instance", "element"] as const)
  test(`a change of source ends an active ${target} pick once with source-change and keeps the shell`, async (t) => {
    const host = await elementHost(t, { mounted: listedMount() });
    const shell = host.rendered.container.querySelector("[data-mokly-shell]");
    assert.ok(shell);
    await act(() => host.handle().startPick(target));
    await act(async () => {
      host.changeSource();
      await flush();
    });
    await act(flush);
    assert.deepEqual(host.picks, ["start", { reason: "source-change" }]);
    assert.ok(
      host.rendered.container.querySelector("[data-mokly-shell]") === shell,
      "The shell stays mounted",
    );
    assert.deepEqual(host.errors, []);
  });
