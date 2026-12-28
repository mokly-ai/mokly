/** The frames of an element pick whose start one of them fails. */

import type { TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { deferred } from "./frame_inspection_fixture.js";
import { recordingMount, usageUpdateHost } from "./usage_update_harness.js";

export const click = {
  type: "click",
  key: null,
  boxes: [],
  element: 1,
} as const;

type Mount = ReturnType<typeof recordingMount>;

/** A mount whose lists from call `from` on fail, until call `to`. */
export function failingLists(from: number, to = Infinity): Mount {
  return recordingMount(async (call) => {
    if (call >= from && call < to) throw new FrameError("invalid-message");
  });
}

/** Reject each start of the mount's pick with `code`. */
export function rejectStart(
  { mounted, record }: Mount,
  code: "invalid-boundary" | "unavailable",
): void {
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) throw new FrameError(code);
  };
}

/** Start an element pick, and hold the start of the Desktop frame's pick. */
export async function heldStart(t: TestContext, desktop: Mount, mobile: Mount) {
  const starting = deferred<void>();
  desktop.mounted.pickElements = async (active) => {
    desktop.record(`pick:${active}`);
    if (active) await starting.promise;
  };
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const held = desktop.next("pick:true");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    pick.catch(() => undefined);
    await held;
  });
  return { host, pick, starting, release: () => starting.resolve() };
}
