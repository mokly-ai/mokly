import assert from "node:assert/strict";
import { test } from "node:test";

import { useViewerConfiguration } from "../../data/viewer-configuration";

import { agentRequests, configuration } from "./agent-fixtures";
import { probeAgentHook } from "./agent-hook-probe";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

test("one viewer configuration read supplies both flags across rerenders", async (t) => {
  const answer = configuration({ branchSandboxes: false });
  const requests = agentRequests(t, Response.json(answer));
  await probeAgentHook(useViewerConfiguration, async (show, snapshots) => {
    await show(undefined);
    assert.deepEqual(snapshots[0].state, { status: "loading" });
    assert.deepEqual(snapshots.at(-1)?.state, {
      status: "ready",
      value: answer,
    });

    await show(undefined);
    assert.deepEqual(
      requests.map((request) => [
        request.method,
        new URL(request.url).pathname,
      ]),
      [["GET", "/v1/configuration"]],
    );
    assert.deepEqual(snapshots.at(-1)?.state, {
      status: "ready",
      value: answer,
    });
  });
});
