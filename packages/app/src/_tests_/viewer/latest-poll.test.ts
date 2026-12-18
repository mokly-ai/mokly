import "../dom";

import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import {
  latestPollIntervalMs,
  useLatestPublication,
} from "../../viewer/latest";

import { branchRow } from "./build-fixtures";

/**
 * Mount the poll of branch `main`, shown at p1, in a tab whose visibility
 * the test sets, and count the reads of the branch list.
 */
async function mountPoll(t: TestContext, visible: boolean) {
  let shown = visible;
  t.mock.getter(document, "visibilityState", () =>
    shown ? "visible" : "hidden",
  );
  t.mock.timers.enable({ apis: ["setInterval"] });
  const reads = { count: 0 };
  const http: Middleware = {
    onRequest({ schemaPath }) {
      assert.equal(schemaPath, "/v1/projects/{projectId}/branches");
      reads.count += 1;
      return Response.json({
        items: [branchRow("main", { latestPublicationId: "p2" })],
        nextCursor: null,
      });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const hook = renderHook(() =>
    useLatestPublication({
      projectId: "project",
      currentId: "p1",
      branch: "main",
      enabled: true,
    }),
  );
  t.after(hook.unmount);
  await act(async () => undefined);
  return {
    hook,
    reads,
    async tick(ms: number) {
      await act(async () => t.mock.timers.tick(ms));
    },
    async showTab() {
      shown = true;
      await act(async () =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
    },
  };
}

test("a visible tab asks for the newest publication at once, then every minute", async (t) => {
  const poll = await mountPoll(t, true);
  assert.equal(poll.reads.count, 1);
  assert.equal(poll.hook.result.current, "p2");
  // The contract's sixty seconds as a literal, so a changed interval fails.
  await poll.tick(59_999);
  assert.equal(poll.reads.count, 1);
  await poll.tick(1);
  assert.equal(poll.reads.count, 2);
});

test("a hidden tab asks nothing until it shows", async (t) => {
  const poll = await mountPoll(t, false);
  await poll.tick(latestPollIntervalMs);
  assert.equal(poll.reads.count, 0);
  assert.equal(poll.hook.result.current, undefined);
  await poll.showTab();
  assert.equal(poll.reads.count, 1);
  assert.equal(poll.hook.result.current, "p2");
});
