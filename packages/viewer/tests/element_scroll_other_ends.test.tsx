/**
 * What a scroll to an element rejects with when its frame lost its element
 * details earlier, and something else ends the element pick or the element
 * highlight beside it: `disposed`, with no error of the scroll.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import {
  failingPage,
  OWNERS,
  startScroll,
  type Owner,
} from "./element_scroll_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { readyUpdate, usageUpdateHost } from "./usage_update_harness.js";

/**
 * A pick or a highlight whose start waits for the Desktop frame, and a scroll
 * that waits in the Mobile frame, whose list then fails.
 */
async function startBeside(t: TestContext, owner: Owner) {
  const desktop = failingPage();
  const mobile = failingPage();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const start = deferred<void>();
  if (owner === "pick") desktop.mounted.pickElements = () => start.promise;
  else desktop.mounted.highlight = () => start.promise;
  let call!: Promise<void>;
  await act(async () => {
    call =
      owner === "pick"
        ? host.handle().startPick("element")
        : host.handle().highlightElements([host.element, host.mobileElement]);
    call.catch(() => undefined);
  });
  await settle();
  const hold = deferred<void>();
  t.after(() => hold.resolve());
  mobile.page.hold = hold.promise;
  const outcome = await startScroll(host, "mobile");
  mobile.lists.fail = true;
  host.emit({ type: "layers" }, "mobile");
  await settle();
  assert.equal(await outcome(), "pending");
  return { call, desktop, host, outcome, start };
}

for (const owner of OWNERS) {
  test(`new usage of another frame that ends the start of an element ${owner} rejects a scroll with disposed`, async (t) => {
    const { call, host, outcome, start } = await startBeside(t, owner);
    host.update(readyUpdate());
    await settle();
    assert.equal(await outcome(), "disposed");
    await assert.rejects(call, { code: "disposed" });
    assert.deepEqual(host.errors, []);
    start.resolve();
  });

  test(`another frame that refuses the start of an element ${owner} rejects a scroll with disposed`, async (t) => {
    const { call, host, outcome, start } = await startBeside(t, owner);
    start.reject(new FrameError("limit"));
    await settle();
    assert.equal(await outcome(), "disposed");
    await assert.rejects(call, { code: "limit" });
    assert.equal(host.errors.length, 1);
  });
}

test("the failed list of another frame that ends an element pick rejects a scroll with disposed in a frame that left the pick before", async (t) => {
  const { call, desktop, host, outcome, start } = await startBeside(t, "pick");
  start.resolve();
  await settle();
  await call;
  desktop.lists.fail = true;
  host.emit({ type: "layers" });
  await settle();
  assert.equal(await outcome(), "disposed");
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.errors, []);
});
