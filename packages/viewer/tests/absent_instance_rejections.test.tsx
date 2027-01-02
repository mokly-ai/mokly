/**
 * What an instance method rejects with when its reference names no instance
 * of the shown frames, or an instance of a frame that failed: the
 * `missing-instance` error, as the element methods do, and one `frame` error
 * to the host. Another failure of the method keeps the viewer's own error,
 * which has no code.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { InstanceRef, MoklyViewerHandle } from "../src/host/types.js";

import { elementHost, hostMount } from "./frame_element_host_fixture.js";
import { deferred, reference } from "./frame_inspection_fixture.js";
import { outcomeOf, shownHighlight } from "./frame_modes_fixture.js";

const MESSAGE = "This instance is unavailable in the current view.";

const CALLS = {
  highlightInstance: (handle, instance) => handle.highlightInstance(instance),
  highlightInstances: (handle, instance) =>
    handle.highlightInstances([instance]),
  scrollToInstance: (handle, instance) => handle.scrollToInstance(instance),
} satisfies Record<
  string,
  (handle: MoklyViewerHandle, instance: InstanceRef) => Promise<void>
>;

for (const [name, call] of Object.entries(CALLS)) {
  test(`${name} rejects an absent instance key with missing-instance and reports one error`, async (t) => {
    const host = await elementHost(t);
    const absent = { ...host.instance, key: "f".repeat(64) };
    await act(() =>
      assert.rejects(call(host.handle(), absent), {
        name: "FrameError",
        code: "missing-instance",
      }),
    );
    assert.deepEqual(host.errors, [{ code: "frame", message: MESSAGE }]);
  });

  test(`${name} rejects an instance of a frame that failed to load with missing-instance and reports one error`, async (t) => {
    const host = await elementHost(t, { loadFailure: new Error("offline") });
    await act(() =>
      assert.rejects(call(host.handle(), host.instance), {
        name: "FrameError",
        code: "missing-instance",
      }),
    );
    assert.deepEqual(host.errors, [{ code: "frame", message: MESSAGE }]);
  });

  test(`${name} rejects a refusal of the frame with the viewer's own error`, async (t) => {
    const mounted = hostMount();
    const refuse = async () => {
      throw new FrameError("missing-instance");
    };
    mounted.highlight = refuse;
    mounted.scrollTo = refuse;
    const host = await elementHost(t, { mounted });
    await act(() =>
      assert.rejects(call(host.handle(), host.instance), (error) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, MESSAGE);
        assert.equal("code" in error, false);
        return true;
      }),
    );
    assert.deepEqual(host.errors, [{ code: "frame", message: MESSAGE }]);
  });
}

test("highlightInstances rejects an instance of a frame that failed after it loaded with missing-instance", async (t) => {
  const host = await elementHost(t);
  host.emit({ type: "error", code: "timeout" });
  await act(() =>
    assert.rejects(host.handle().highlightInstances([host.instance]), {
      name: "FrameError",
      code: "missing-instance",
    }),
  );
});

test("scrollToInstance calls no instance absent when its frame takes new usage during the wait", async () => {
  const { inspection, second } = await shownHighlight();
  const ready = deferred<MountedFrame>();
  second.session.ready = ready.promise;
  const scroll = outcomeOf(
    inspection.scrollToInstance(reference(second.session), [second.session]),
  );
  second.session.usageRevision += 1;
  ready.reject(new FrameError("disposed"));
  assert.equal(await scroll, "disposed");
});
