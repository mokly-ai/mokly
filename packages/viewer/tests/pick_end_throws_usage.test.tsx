/**
 * A value that the host's `onPickEnd` throws when new usage or a frame that
 * leaves ends the pick: every listener of the frame registry still hears the
 * change, and the value reaches the host unchanged.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { settle } from "./frame_element_page_fixture.js";
import { throwAtPickEnd, uncaughtValues } from "./pick_end_throw_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

type Mount = ReturnType<typeof recordingMount>;

/** What ends the pick of the Desktop frame, and the reason of its end. */
interface UsageEnd {
  name: string;
  target: "element" | "instance";
  reason: "error" | "evidence" | "navigation";
  codes: readonly string[];
  usage(): CatalogueUsage;
  /** Changes the frame before the pick, or before the update. */
  before?(mount: Mount): void;
  fails?(mount: Mount): void;
}

const pending = (): CatalogueUsage => ({ status: "pending" });
const replaces = ({ mounted }: Mount) => void delete mounted.updateUsage;
const rejects = ({ mounted }: Mount) => {
  mounted.updateUsage = async () => {
    throw new Error("The frame did not take the usage.");
  };
};
const refusesPick = ({ mounted }: Mount) => {
  mounted.pickElements = async (active) => {
    if (active) throw new FrameError("unavailable");
  };
  mounted.highlight = async (_keys, mode) => {
    if (mode === "pick") throw new FrameError("limit");
  };
};

const ENDS: readonly UsageEnd[] = (["element", "instance"] as const).flatMap(
  (target): UsageEnd[] => [
    {
      name: "usage that is not ready",
      target,
      reason: "evidence",
      codes: [],
      usage: pending,
    },
    {
      name: "a usage update that replaces its frame",
      target,
      reason: "navigation",
      codes: [],
      usage: readyUpdate,
      before: replaces,
    },
    {
      name: "a usage update that its frame rejects",
      target,
      reason: "evidence",
      codes: [],
      usage: readyUpdate,
      fails: rejects,
    },
    {
      name: "a frame that refuses to pick again after a usage update",
      target,
      reason: "error",
      codes: ["frame"],
      usage: readyUpdate,
      fails: refusesPick,
    },
  ],
);

/** Two frames with an active pick whose `onPickEnd` throws. */
async function pickingHost(
  t: TestContext,
  target: UsageEnd["target"],
  desktop = recordingMount(),
) {
  const host = await usageUpdateHost(t, desktop.mounted, {
    mobile: recordingMount(),
  });
  const uncaught = uncaughtValues(t);
  await act(() => host.handle().startPick(target));
  return { host, uncaught, value: throwAtPickEnd(host.picks) };
}

for (const { name, target, reason, codes, usage, before, fails } of ENDS)
  test(`${name} ends an ${target} pick whose end throws, and every registry listener hears the update`, async (t) => {
    const desktop = recordingMount();
    before?.(desktop);
    const { host, uncaught, value } = await pickingHost(t, target, desktop);
    fails?.(desktop);
    const registry = host.registry();
    const heard: (number | undefined)[] = [];
    const known = registry.values()[0]!;
    const revision = known.usageRevision;
    registry.subscribe(() => heard.push(known.usageRevision));
    host.update(usage());
    const atUpdate = [...heard];
    await settle();
    assert.equal(atUpdate.includes(revision + 1), true);
    assert.deepEqual([...host.picks], ["start", { reason }]);
    assert.deepEqual(
      host.errors.map(({ code }) => code),
      codes,
    );
    assert.deepEqual(uncaught, [value]);
  });

for (const target of ["element", "instance"] as const)
  test(`a frame that leaves ends an ${target} pick whose end throws, and every registry listener hears it`, async (t) => {
    const { host, uncaught, value } = await pickingHost(t, target);
    const registry = host.registry();
    const frames: number[] = [];
    registry.subscribe(() => frames.push(registry.values().length));
    host.mountMobile(0);
    await settle();
    assert.equal(frames.at(-1), 1);
    assert.deepEqual([...host.picks], ["start", { reason: "navigation" }]);
    assert.deepEqual(host.errors, []);
    assert.deepEqual(uncaught, [value]);
  });

test("an unmount tells the host an end that still waits, and nothing later", async (t) => {
  const host = await usageUpdateHost(t, recordingMount().mounted);
  await act(() => host.handle().startPick());
  host.update(pending());
  host.unmount();
  const atUnmount = [...host.picks];
  await settle();
  assert.deepEqual(atUnmount, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.picks, atUnmount);
});

test("a cancel of a new pick that still starts leaves the value of the earlier pick's end to the page", async (t) => {
  const { host, uncaught, value } = await pickingHost(t, "instance");
  let thrown: unknown;
  host.update(pending());
  const start = host.handle().startPick();
  try {
    host.handle().cancelPick();
  } catch (error) {
    thrown = error;
  }
  await act(() => assert.rejects(start, { code: "disposed" }));
  assert.equal(thrown, undefined);
  assert.deepEqual([...host.picks], ["start", { reason: "evidence" }]);
  assert.deepEqual(uncaught, [value]);
});

test("a host that unmounts the viewer inside onPickEnd hears no later error", async (t) => {
  const host = await usageUpdateHost(t, recordingMount().mounted);
  await act(() => host.handle().startPick());
  const record = host.picks.push.bind(host.picks);
  host.picks.push = (...ends) => {
    host.unmount();
    return record(...ends);
  };
  host.emit({ type: "error", code: "timeout" });
  await settle();
  assert.deepEqual([...host.picks], ["start", { reason: "error" }]);
  assert.deepEqual(host.errors, []);
});
