import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";
import { act } from "react";

import { api } from "../../api/client";
import { useAgentBranchWatch } from "../../data/use-agent-branch-watch";

import { agentBranch, agentSession } from "./agent-fixtures";
import { probeAgentHook } from "./agent-hook-probe";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

test("the branch hook shows a start answer at navigation and drops the old branch's pending read", async (t) => {
  const before = agentBranch();
  const after = agentBranch({ name: "jo/paris-2345", id: "new-branch" });
  const session = agentSession({
    id: "new-session",
    branch: after.name,
    agentBranchId: after.id,
  });
  const oldRead = Promise.withResolvers<Response>();
  const sent: string[] = [];
  const mock: Middleware = {
    onRequest({ request, schemaPath }) {
      sent.push(schemaPath);
      if (schemaPath.endsWith("/agent-sessions")) return oldRead.promise;
      if (request.method === "GET") return Response.json(after);
      return new Response(null, { status: 204 });
    },
  };
  api.use(mock);
  t.after(() => {
    api.eject(mock);
  });
  t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => {} });
  });
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: Object.assign(new EventTarget(), { visibilityState: "visible" }),
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "document");
  });

  const tab = { kind: "closed" } as const;
  const { projectId } = after;
  await probeAgentHook(useAgentBranchWatch, async (show, snapshots) => {
    await show({ projectId, branchName: before.name, tab });
    assert.deepEqual(snapshots.at(-1)?.state?.branch, { status: "loading" });
    assert.deepEqual(sent, ["/v1/projects/{projectId}/agent-sessions"]);
    const nextRender = snapshots.length;

    await show({
      projectId,
      branchName: after.name,
      tab,
      initial: { branch: after, session },
    });
    assert.deepEqual(snapshots[nextRender].state?.branch, {
      status: "ready",
      value: after,
    });

    await act(async () => {
      oldRead.resolve(
        Response.json({ items: [agentSession()], nextCursor: null }),
      );
      await oldRead.promise;
    });
    assert.deepEqual(snapshots.at(-1)?.state?.branch, {
      status: "ready",
      value: after,
    });
    assert.deepEqual(sent, [
      "/v1/projects/{projectId}/agent-sessions",
      "/v1/projects/{projectId}/agent-branches/{branchId}/reader",
      "/v1/projects/{projectId}/agent-branches/{branchId}",
    ]);
  });
});
