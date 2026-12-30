/**
 * Two frames whose instances the host can highlight or pick, and a
 * `highlightElements` call that waits for the Desktop frame.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { InstanceRef } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import {
  fakeLayout,
  screenPath,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { recordingMount, usageUpdateHost } from "./usage_update_harness.js";

const key = entryInstanceKey("action");
const desktopInstance: InstanceRef = {
  screenPath,
  viewport: "desktop",
  colorScheme: "light",
  key,
};
const both: InstanceRef[] = [
  desktopInstance,
  { ...desktopInstance, viewport: "mobile" },
];

export type Host = Awaited<ReturnType<typeof usageUpdateHost>>;

function listingMount() {
  const mount = recordingMount();
  mount.mounted.listInstanceBoundaries = async () => [
    { key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  return mount;
}

/** Two frames that show `before`, with no call on record yet. */
export async function twoFrames(
  t: TestContext,
  before: (host: Host) => Promise<void>,
) {
  const desktop = listingMount();
  const mobile = listingMount();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  // Each frame has a size, so that its highlight mask draws.
  fakeLayout(t);
  await act(() => before(host));
  await settle();
  desktop.calls.length = 0;
  mobile.calls.length = 0;
  return { desktop, host, mobile };
}

/** Hold the answers of a mount to requests for `held`, and record each one. */
export function holdMode(
  mount: ReturnType<typeof recordingMount>,
  held: "highlight" | "off" | "pick",
) {
  const answer = deferred<void>();
  mount.mounted.highlight = async (_keys, mode) => {
    mount.record(mode);
    if (mode === held) await answer.promise;
  };
  return answer;
}

/** The outcome of a host call: pending, shown, or the code of its error. */
export async function follow(call: () => Promise<void>) {
  let outcome = "pending";
  await act(async () => {
    void call().then(
      () => (outcome = "shown"),
      (error: { code: string }) => (outcome = error.code),
    );
    await flush();
  });
  return () => outcome;
}

/** Two frames that show `before`, and a call that waits for the Desktop frame. */
export async function waitingCall(
  t: TestContext,
  before: (host: Host) => Promise<void>,
) {
  const { desktop, host, mobile } = await twoFrames(t, before);
  const answer = deferred<void>();
  const list = desktop.mounted.listElementBoundaries.bind(desktop.mounted);
  desktop.mounted.listElementBoundaries = async (elements) => {
    await answer.promise;
    return list(elements);
  };
  const outcome = await follow(() =>
    host.handle().highlightElements([host.element]),
  );
  assert.equal(outcome(), "pending");
  return { answer, desktop, host, mobile, outcome };
}

/** Highlight the instance of both frames. */
export const highlightBoth = (host: Host) =>
  host.handle().highlightInstances(both);

/** Highlight the instance of the Mobile frame. */
export const highlightMobile = (host: Host) =>
  host.handle().highlightInstances(both.slice(1));
