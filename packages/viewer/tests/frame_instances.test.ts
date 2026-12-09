import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";

import {
  frameUsageState,
  readyFrameUsage,
} from "../src/shell/frame_instances.js";

import { addFrame, elementRegistry } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { checkedPage, instance, readyUsage } from "./layers_fixture.js";

test("a session gives its usage only while its page is ready and its usage is ready, well formed, and inside the inspector's bounds", () => {
  const { usage } = checkedPage();
  const { registry } = elementRegistry();
  const ready = addFrame(registry, { usage }).session;
  assert.equal(readyFrameUsage(ready), usage);
  assert.equal(readyFrameUsage(undefined), undefined);
  const mount = deferred<MountedFrame>();
  const loading = addFrame(registry, { loading: mount.promise, usage });
  assert.equal(readyFrameUsage(loading.session), undefined);
  const failed = addFrame(registry, { usage }).session;
  failed.status = "error";
  assert.equal(readyFrameUsage(failed), undefined);
  const pending = addFrame(registry, { usage: { status: "pending" } }).session;
  assert.equal(readyFrameUsage(pending), undefined);
  // Ranges that name keys that no instance has fail the frame's usage check,
  // which throws for them.
  const malformed = { ...usage, instances: [] };
  const malformedSession = addFrame(registry, { usage: malformed }).session;
  assert.doesNotThrow(() => frameUsageState(malformedSession));
  assert.deepEqual(frameUsageState(malformedSession), {
    status: "unavailable",
  });
  // One instance with 4,097 copies passes the bound of 4,096 ranges.
  const key = "e".repeat(64);
  const beyond = readyUsage({
    instances: [instance(key, "components/badge", "many")],
    ranges: Array.from({ length: 4097 }, (_, index) => ({
      id: `r-${index}`,
      target: { kind: "instance" as const, instanceKey: key },
    })),
  });
  // The status alone, so that a failure does not print 4,097 ranges.
  const beyondSession = addFrame(registry, { usage: beyond }).session;
  assert.equal(readyFrameUsage(beyondSession)?.status, undefined);
});
