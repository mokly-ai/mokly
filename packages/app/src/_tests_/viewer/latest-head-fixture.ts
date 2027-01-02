import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type {
  ViewSandbox,
  ViewSandboxPreparation,
} from "../../data/view-sandboxes";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * A stored commit of a branch on the stage whose newer head has no ready
 * publication, and the routes that prepare the head's view sandbox.
 */

const shown = publication({ id: "p1", branch: "topic" });
export const head = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
export const pushed = "b2c3d4e5f60718293a4b5c6d7e8f9012345678a1";
export const ready = { id: "link", online: true, serve: "ready" } as const;
const project = {
  id: "proj",
  workspaceSlug: "acme",
  slug: "web",
  repositoryConnected: true,
  publishingAllowed: true,
};

export function sandboxAt(
  commit: string,
  sandbox: ViewSandbox["sandbox"],
): ViewSandbox {
  return {
    id: "head-" + commit.slice(0, 4),
    projectId: "proj",
    reference: { kind: "branch", name: "topic" },
    commit,
    headSha: commit,
    sandbox,
  };
}

export function backend(t: TestContext) {
  const state = {
    head,
    sandbox: (commit: string) =>
      sandboxAt(commit, { state: "starting", step: "cloning", link: null }),
    requests: [] as { mode: string | null; body: { commit: string } }[],
    reads: [] as string[],
    outcome: "sandbox" as ViewSandboxPreparation["outcome"],
    refused: false,
    visibility: "visible" as DocumentVisibilityState,
    hideAfterRead: false,
  };
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.getter(document, "visibilityState", () => state.visibility);
  const http: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (schemaPath.endsWith("/branches"))
        return Response.json({
          items: [branchRow("topic", { headSha: state.head })],
          nextCursor: null,
        });
      if (schemaPath.endsWith("/publications")) {
        state.visibility = state.hideAfterRead ? "hidden" : state.visibility;
        return Response.json({ items: [], nextCursor: null });
      }
      if (schemaPath === "/v1/projects/{projectId}/view-sandboxes") {
        const body = (await request.json()) as { commit: string };
        const mode = new URL(request.url).searchParams.get("mode");
        state.requests.push({ mode, body });
        if (state.refused) return new Response(null, { status: 503 });
        const { outcome } = state;
        return Response.json(
          outcome === "sandbox"
            ? { outcome, sandbox: state.sandbox(body.commit) }
            : { outcome },
        );
      }
      assert.equal(
        schemaPath,
        "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}",
      );
      state.reads.push(request.url);
      return Response.json(state.sandbox(state.head));
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  return state;
}

export function mount(t: TestContext, viewSandbox: boolean | undefined = true) {
  const followed: string[] = [];
  const hook = renderHook(
    ({ noticed }) =>
      useViewLatest(
        project,
        { kind: "publication", publication: shown },
        { ref: { kind: "branch", name: "topic" }, viewSandbox },
        { follow: (href) => void followed.push(href), reload: () => undefined },
        noticed,
      ),
    { initialProps: { noticed: false } },
  );
  t.after(hook.unmount);
  const settle = () =>
    act(async () => {
      for (let turn = 0; turn < 4; turn += 1)
        await new Promise((done) => setImmediate(done));
    });
  return {
    hook,
    followed,
    async tick(ms = latestPollIntervalMs) {
      await act(async () => t.mock.timers.tick(ms));
      await settle();
    },
  };
}
