import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import { carried } from "../error-data-fixtures";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * A paused view sandbox whose resume the API refuses, as
 * `viewer-chrome-live-stage.md` gives it, where the stage shows only the
 * sandbox and where it shows the stored screens of the commit.
 */

type Sandbox = ViewSandbox["sandbox"];
type Refusal = "agent-minutes-spent" | "unavailable";

const row = publication({ id: "p1", branch: "topic" });
const commit = row.headSha ?? "";
const reference = { kind: "branch", name: "topic" } as const;
const spent = carried["agent-minutes-spent"];
const minutes = { kind: "minutes", spent } as const;

const starting: Sandbox = { state: "starting", step: "cloning", link: null };
const paused: Sandbox = { state: "paused", step: null, link: null };
const running: Sandbox = {
  state: "running",
  step: null,
  link: { id: "link", online: true, serve: "ready" },
};

function record(sandbox: Sandbox): ViewSandbox {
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

/** Open the branch, with or without stored screens, over a scripted sandbox. */
async function open(t: TestContext, first: Sandbox, stored = false) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const state = {
    sandbox: first,
    refusal: undefined as Refusal | undefined,
    starts: 0,
    reads: 0,
  };
  const http: Middleware = {
    onRequest({ request, schemaPath }) {
      if (schemaPath.endsWith("/view-sandboxes")) {
        state.starts += 1;
        return state.refusal
          ? refused(state.refusal)
          : Response.json(record(state.sandbox));
      }
      if (schemaPath.endsWith("/{viewSandboxId}")) {
        state.reads += 1;
        return Response.json(record(state.sandbox));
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
  const { result, unmount } = renderHook(() =>
    useViewerEntry(
      {
        projectId: "proj",
        ref: reference,
        publishingAllowed: true,
        viewSandbox: true,
      },
      { kind: "off" },
      undefined,
      true,
      false,
      true,
    ),
  );
  t.after(unmount);
  const settle = () =>
    act(async () => new Promise((done) => setImmediate(done)));
  await settle();
  return {
    state,
    settle,
    viewer: () => result.current,
    stage() {
      const { entry } = result.current;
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

test("a refused resume shows its card until a read finds the sandbox running, and starts nothing meanwhile", async (t) => {
  const app = await open(t, running);
  assert.equal(app.stage().kind, "live");
  assert.equal(app.state.starts, 1);

  app.state.refusal = "agent-minutes-spent";
  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 2);
  assert.deepEqual(app.stage(), minutes);

  await app.read(paused, 60_000);
  assert.deepEqual(app.stage(), minutes);
  await app.read({ state: "lost", step: null, link: null }, 60_000);
  assert.deepEqual(app.stage(), minutes);
  assert.equal(app.state.starts, 2);

  await app.read(starting, 60_000);
  assert.deepEqual(app.stage(), {
    kind: "starting",
    sandbox: record(starting),
  });
  await app.read(running, 3_000);
  assert.equal(app.stage().kind, "live");

  // The next pause is a new one, so the app resumes the sandbox again.
  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 3);
  assert.deepEqual(app.stage(), minutes);
});

test("Try again on the card of a refused resume calls the start route again", async (t) => {
  const app = await open(t, running);
  app.state.refusal = "unavailable";
  await app.read(paused, 60_000);
  assert.equal(app.stage().kind, "failed");
  await app.read(paused, 60_000);
  assert.equal(app.stage().kind, "failed");
  assert.equal(app.state.starts, 2);

  app.state.refusal = undefined;
  app.state.sandbox = starting;
  const { entry } = app.viewer();
  assert.equal(entry.kind, "view-sandbox");
  await act(async () => entry.onRetry?.());
  await app.settle();
  assert.equal(app.state.starts, 3);
  assert.equal(app.stage().kind, "starting");
});

test("over stored screens, a refused resume makes Props read-only until a read finds the sandbox running", async (t) => {
  const app = await open(t, starting, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.equal(app.viewer().liveStart?.state, "starting");

  app.state.refusal = "agent-minutes-spent";
  await app.read(paused, 3_000);
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().entry.kind, "publication");
  assert.equal(app.viewer().liveStart?.state, "unavailable");
  assert.equal(app.viewer().behind, undefined);

  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "unavailable");

  await app.read(running, 60_000);
  assert.equal(app.stage().kind, "live");
});
