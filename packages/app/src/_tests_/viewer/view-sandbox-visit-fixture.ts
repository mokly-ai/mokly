import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { LiveNotice } from "../../api/types";
import { liveClient } from "../../data/live-client";
import type { LiveSubscription } from "../../data/live-client";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import { carried } from "../error-data-fixtures";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";
import { useInstalledScreens } from "./session-host-fixture";
import type { Viewer } from "./session-host-fixture";

export type Sandbox = ViewSandbox["sandbox"];
type Refusal = "agent-minutes-spent" | "unavailable";

const row = publication({ id: "p1", branch: "topic" });
const commit = row.headSha ?? "";
const reference = { kind: "branch", name: "topic" } as const;
const spent = carried["agent-minutes-spent"];
export const minutes = { kind: "minutes", spent } as const;

export const starting: Sandbox = {
  state: "starting",
  step: "cloning",
  link: null,
};
export const paused: Sandbox = {
  state: "paused",
  step: null,
  link: { id: "link", online: false, serve: "stopped" },
};
export const running: Sandbox = {
  state: "running",
  step: null,
  link: { id: "link", online: true, serve: "ready" },
};
export const offline: Sandbox = {
  state: "running",
  step: null,
  link: { id: "link", online: false, serve: "ready" },
};

export function record(sandbox: Sandbox): ViewSandbox {
  return {
    id: "view",
    projectId: "proj",
    reference,
    commit,
    headSha: commit,
    sandbox,
  };
}

function refused(reason: Refusal): Response {
  const error = {
    code: "failed-precondition",
    reason,
    message: "No.",
    request_id: "ref",
    ...(reason === "agent-minutes-spent" ? { data: spent } : {}),
  };
  return Response.json({ error }, { status: 409 });
}

/**
 * Open the branch, with or without stored screens, over a scripted view
 * sandbox. It counts the starts and the reads of the sandbox. `useStage` is
 * what shows the entry; by default it installs live screens at once.
 */
export async function openViewSandbox(
  t: TestContext,
  first: Sandbox,
  stored = false,
  useStage: (viewer: Viewer) => void = useInstalledScreens,
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let socket: LiveSubscription | undefined;
  t.mock.method(
    liveClient,
    "subscribe",
    (_project: string, subscription: LiveSubscription) => {
      socket = subscription;
      return () => undefined;
    },
  );
  const state = {
    sandbox: first,
    refusal: undefined as Refusal | undefined,
    starts: 0,
    reads: 0,
    held: undefined as Promise<void> | undefined,
  };
  const http: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (schemaPath.endsWith("/view-sandboxes")) {
        state.starts += 1;
        return state.refusal
          ? refused(state.refusal)
          : Response.json(record(state.sandbox));
      }
      if (schemaPath.endsWith("/{viewSandboxId}")) {
        state.reads += 1;
        const answer = Response.json(record(state.sandbox));
        await state.held;
        return answer;
      }
      const items = schemaPath.endsWith("/branches")
        ? [
            branchRow("topic", {
              headSha: commit,
              latestPublicationId: stored ? row.id : null,
            }),
          ]
        : schemaPath.endsWith("/publications") && stored
          ? [row]
          : [];
      assert.equal(request.method, "GET");
      return schemaPath.endsWith("/{publicationId}")
        ? Response.json(row)
        : Response.json({ items, nextCursor: null });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const visit = () =>
    renderHook(
      ({ noticed, repository }) => {
        const viewer = useViewerEntry(
          {
            projectId: "proj",
            ref: reference,
            publishingAllowed: true,
            viewSandbox: true,
          },
          { kind: "off" },
          undefined,
          repository,
          noticed,
          true,
        );
        useStage(viewer);
        return viewer;
      },
      { initialProps: { noticed: false, repository: true } },
    );
  let hook = visit();
  t.after(() => hook.unmount());
  const settle = () =>
    act(async () => new Promise((done) => setImmediate(done)));
  await settle();
  return {
    state,
    settle,
    viewer: () => hook.result.current,
    /** Leave the viewer and open the same address again. */
    async visitAgain() {
      hook.unmount();
      hook = visit();
      await settle();
    },
    /** The project's socket opens. */
    async connect() {
      await act(async () => hook.rerender({ noticed: true, repository: true }));
      await act(async () => socket?.onState?.("up"));
    },
    /** The project's repository disconnects, or connects again. */
    async repository(connected: boolean) {
      await act(async () =>
        hook.rerender({ noticed: false, repository: connected }),
      );
      await settle();
    },
    async linkNotice(id: string) {
      const notice = { type: "notice", kind: "connect-link", id, sequence: 0 };
      await act(async () => socket?.onNotice?.(notice as LiveNotice));
      await settle();
    },
    stage() {
      const { entry } = hook.result.current;
      assert.equal(entry.kind, "view-sandbox");
      return entry.sandbox;
    },
    /** The next read of the sandbox finds this state. */
    async read(sandbox: Sandbox, afterMs: number) {
      state.sandbox = sandbox;
      const { reads } = state;
      await act(async () => t.mock.timers.tick(afterMs));
      await settle();
      assert.equal(state.reads, reads + 1);
    },
  };
}
