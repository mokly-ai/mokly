import assert from "node:assert/strict";
import { test } from "node:test";

import { useDraftStart } from "../../../viewer/panels/use-start-from";
import { apiFailure } from "../../api-responses";
import { agentRequests } from "../../data/agent-fixtures";
import { probeAgentHook } from "../../data/agent-hook-probe";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

test("a search with only longer branch names falls back to the default after one page", async (t) => {
  const requests = agentRequests(
    t,
    Response.json({
      items: [
        { name: "main", default: true, committedAt: null },
        { name: "feature/cards", default: false, committedAt: null },
      ],
      nextCursor: "more-branches",
    }),
    Response.json({
      items: [
        { name: "release/2-fix", default: false, committedAt: null },
        { name: "release/2-docs", default: false, committedAt: null },
      ],
      nextCursor: "more-matches",
    }),
  );

  await probeAgentHook(useDraftStart, async (show, snapshots) => {
    await show({ projectId: "project", named: "release/2", enabled: true });

    const path = "/v1/projects/project/start-branches";
    assert.deepEqual(
      requests.map(({ method, url }) => {
        const { pathname, searchParams } = new URL(url);
        return [method, pathname, [...searchParams]];
      }),
      [
        ["GET", path, []],
        ["GET", path, [["search", "release/2"]]],
      ],
    );
    assert.deepEqual(snapshots.at(-1)?.state, {
      status: "ready",
      value: { shown: undefined, defaultBranch: "main" },
    });
  });
});

test("a bar's branch whose name the route's search refuses falls back to the default", async (t) => {
  agentRequests(
    t,
    Response.json({
      items: [{ name: "main", default: true, committedAt: null }],
      nextCursor: "more-branches",
    }),
    new Response(apiFailure("validation-failed").body, {
      status: apiFailure("validation-failed").status,
      headers: { "content-type": "application/json" },
    }),
  );

  await probeAgentHook(useDraftStart, async (show, snapshots) => {
    await show({ projectId: "project", named: "a\u0085b", enabled: true });
    assert.deepEqual(snapshots.at(-1)?.state, {
      status: "ready",
      value: { shown: undefined, defaultBranch: "main" },
    });
  });
});
