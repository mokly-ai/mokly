import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";
import type { ReactNode } from "react";

import { api } from "../../api/client";
import { useBranchSandboxes } from "../../data/branch-sandboxes";
import { ConfigurationProvider } from "../../data/configuration-provider";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { SessionProvider } from "../../session/context";
import { provesAccess } from "../../viewer/member-access";
import { useRefsRead } from "../../viewer/panels/refs-read";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import { apiFailure } from "../api-responses";
import { configuration } from "../data/agent-fixtures";

import { directReviewer } from "./agent-access-fixtures";
import { branchRow } from "./build-fixtures";

/**
 * What the viewer reads for a reader who is not signed in, where the
 * deployment runs branch sandboxes: nothing that needs an account, neither
 * the agent sessions nor the project's socket, and the view sandbox of a
 * branch, which that reader starts and follows by its reads alone.
 */

const sandbox: ViewSandbox = {
  id: "view",
  projectId: directReviewer.id,
  reference: { kind: "branch", name: "topic" },
  commit: null,
  headSha: null,
  sandbox: { state: "starting", step: "installing", link: null },
};

/** The API and the socket, each of whose uses the answer lists. */
function backend(t: TestContext) {
  const requests: string[] = [];
  const http: Middleware = {
    onRequest({ request, schemaPath }) {
      if (schemaPath === "/v1/configuration")
        return Response.json(configuration());
      if (schemaPath === "/v1/session") {
        const { status, body } = apiFailure("unauthenticated");
        return new Response(body, { status });
      }
      requests.push(request.method + " " + schemaPath.split("/").at(-1));
      if (schemaPath.includes("/view-sandboxes")) return Response.json(sandbox);
      const items = schemaPath.endsWith("/branches")
        ? [branchRow("topic", { latestPublicationId: null })]
        : [];
      return Response.json({ items, nextCursor: null });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const sockets = t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => {} });
  });
  return { requests, sockets };
}

function wrapper({ children }: { children: ReactNode }) {
  return createElement(ConfigurationProvider, {
    children: createElement(SessionProvider, { children }),
  });
}

const settle = () => act(async () => new Promise((done) => setImmediate(done)));

test("a signed-out reader starts and follows a branch's view sandbox with no agent read and no socket", async (t) => {
  const { requests, sockets } = backend(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { result, unmount } = renderHook(
    () => {
      const { discovery, viewSandbox } = useBranchSandboxes(false);
      return useViewerEntry(
        {
          projectId: directReviewer.id,
          ref: { kind: "branch", name: "topic" },
          publishingAllowed: true,
          viewSandbox,
        },
        discovery,
        undefined,
        true,
        provesAccess(undefined, directReviewer),
        false,
      );
    },
    { wrapper },
  );
  t.after(unmount);
  await settle();
  assert.equal(result.current.entry.kind, "view-sandbox");
  assert.deepEqual(requests, ["GET branches", "POST view-sandboxes"]);
  await act(async () => t.mock.timers.tick(3_000));
  await settle();
  assert.deepEqual(requests.slice(2), ["GET {viewSandboxId}"]);
  assert.equal(sockets.mock.callCount(), 0);
});

test("a signed-out reader's Search lists the branches with no agent read", async (t) => {
  const { requests } = backend(t);
  const { result, unmount } = renderHook(() => useRefsRead(directReviewer.id), {
    wrapper,
  });
  t.after(unmount);
  await settle();
  assert.equal(result.current.state.status, "ready");
  assert.deepEqual(requests.sort(), ["GET branches", "GET pull-requests"]);
});
