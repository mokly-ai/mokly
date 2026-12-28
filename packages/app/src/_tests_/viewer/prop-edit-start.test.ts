import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { ConfigurationProvider } from "../../data/configuration-provider";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { useScreenEntry } from "../../screens/viewer/screen-entry";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import { configuration } from "../data/agent-fixtures";
import { carried } from "../error-data-fixtures";

import { project } from "./agent-access-fixtures";
import { branchRow, pullRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * Live screens over stored screens, as `viewer-chrome-live-stage.md` gives
 * them: the first prop edit starts the view sandbox of the branch pinned to
 * the shown commit, the stored screens stay until the sandbox runs after its
 * install and serve is ready, and a serve that stops shows the stored
 * screens again with Try again. The doubles answer the API.
 */

const stored = publication({ id: "p1", branch: "topic" });
const commit = stored.headSha ?? "";
const ready = { id: "link", online: true, serve: "ready" } as const;

function viewSandbox(sandbox: ViewSandbox["sandbox"]): ViewSandbox {
  return {
    id: "view",
    projectId: "proj",
    reference: { kind: "branch", name: "topic" },
    commit,
    headSha: commit,
    sandbox,
  };
}

/** The API, whose view sandbox answer `answer` holds; it lists each use. */
function backend(t: TestContext, first: ViewSandbox | Response) {
  const calls: { call: string; body?: unknown }[] = [];
  let answer = first;
  const http: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (schemaPath === "/v1/configuration")
        return Response.json(configuration());
      const call = request.method + " " + schemaPath.split("/").at(-1);
      if (schemaPath.includes("/view-sandboxes")) {
        const body =
          request.method === "POST" ? await request.json() : undefined;
        calls.push(body === undefined ? { call } : { call, body });
        return answer instanceof Response
          ? answer.clone()
          : Response.json(answer);
      }
      if (schemaPath.endsWith("/branches"))
        return Response.json({
          items: [
            branchRow("topic", { latestPublicationId: "p1", headSha: commit }),
          ],
          nextCursor: null,
        });
      if (schemaPath.endsWith("/publications"))
        return Response.json({ items: [stored], nextCursor: null });
      return Response.json(stored);
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  return {
    calls,
    answer(next: ViewSandbox | Response) {
      answer = next;
    },
  };
}

async function mount(t: TestContext, canStartLive = true) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = renderHook(() =>
    useViewerEntry(
      {
        projectId: "proj",
        ref: { kind: "branch", name: "topic" },
        publishingAllowed: true,
        viewSandbox: true,
      },
      { kind: "off" },
      undefined,
      true,
      false,
      canStartLive,
    ),
  );
  t.after(hook.unmount);
  const settle = () =>
    act(async () => new Promise((done) => setImmediate(done)));
  await settle();
  return {
    result: hook.result,
    unmount: hook.unmount,
    settle,
    async start() {
      await act(async () => hook.result.current.liveStart?.start());
      await settle();
    },
    async read() {
      await act(async () => t.mock.timers.tick(3_000));
      await settle();
    },
  };
}

test("the first prop edit starts the view sandbox pinned to the shown commit, the stored screens stay until it runs after its install, and a stopped serve shows them again with Try again", async (t) => {
  // Serve of the template's CLI is ready while the install still runs.
  const api = backend(
    t,
    viewSandbox({ state: "starting", step: "installing", link: ready }),
  );
  const viewer = await mount(t);
  assert.equal(viewer.result.current.entry.kind, "publication");
  assert.equal(viewer.result.current.liveStart?.state, "idle");
  assert.equal(api.calls.length, 0);

  await viewer.start();
  assert.deepEqual(api.calls, [
    {
      call: "POST view-sandboxes",
      body: { reference: { kind: "branch", name: "topic" }, commit },
    },
  ]);
  assert.equal(viewer.result.current.entry.kind, "publication");
  assert.equal(viewer.result.current.liveStart?.state, "starting");
  assert.equal(viewer.result.current.behind?.kind, "starting");

  const running = viewSandbox({ state: "running", step: null, link: ready });
  api.answer(running);
  await viewer.read();
  assert.deepEqual(viewer.result.current.entry, {
    kind: "view-sandbox",
    reference: { kind: "branch", name: "topic" },
    commit,
    sandbox: { kind: "live", sandbox: running },
    onRetry: (viewer.result.current.entry as { onRetry?: () => void }).onRetry,
    stored,
  });

  api.answer(
    viewSandbox({
      state: "running",
      step: null,
      link: { ...ready, serve: "stopped" },
    }),
  );
  // Without a socket, live screens are read again once a minute.
  await act(async () => t.mock.timers.tick(60_000));
  await viewer.settle();
  assert.equal(viewer.result.current.entry.kind, "publication");
  assert.equal(viewer.result.current.liveStart?.state, "failed");

  await viewer.start();
  const { calls } = api as { calls: { call: string }[] };
  assert.equal(calls.at(-1)?.call, "POST view-sandboxes");
});

test("a second reader of the same commit gets the running view sandbox and its live screens at once", async (t) => {
  backend(t, viewSandbox({ state: "running", step: null, link: ready }));
  const viewer = await mount(t);
  await viewer.start();
  assert.equal(viewer.result.current.entry.kind, "view-sandbox");
});

test("a reader who leaves during the start reads the view sandbox no more", async (t) => {
  const api = backend(
    t,
    viewSandbox({ state: "starting", step: "cloning", link: null }),
  );
  const viewer = await mount(t);
  await viewer.start();
  viewer.unmount();
  await act(async () => t.mock.timers.tick(60_000));
  assert.deepEqual(
    api.calls.map(({ call }) => call),
    ["POST view-sandboxes"],
  );
});

test("spent session minutes make the props read-only with the day when live screens resume", async (t) => {
  const refusal = {
    code: "failed-precondition",
    reason: "agent-minutes-spent",
    message: "No.",
    request_id: "ref",
    data: carried["agent-minutes-spent"],
  };
  backend(t, Response.json({ error: refusal }, { status: 409 }));
  const viewer = await mount(t);
  await viewer.start();
  const liveStart = viewer.result.current.liveStart;
  assert.equal(liveStart?.state, "unavailable");
  assert.match(liveStart?.reason ?? "", /^Live screens resume on /);
  assert.equal(viewer.result.current.behind, undefined);
});

test("a reader who can have no view sandbox gets no live start", async (t) => {
  const api = backend(
    t,
    viewSandbox({ state: "running", step: null, link: ready }),
  );
  const viewer = await mount(t, false);
  assert.equal(viewer.result.current.liveStart, undefined);
  assert.deepEqual(api.calls, []);
});

test("the project address starts live Props for the branch it resolves", async (t) => {
  const { calls } = backend(
    t,
    viewSandbox({ state: "starting", step: "cloning", link: null }),
  );
  const { result, unmount } = renderHook(
    () =>
      useScreenEntry({
        session: undefined,
        project: { ...project, id: stored.projectId },
        named: {},
        pullRequests: undefined,
      }),
    { wrapper: ConfigurationProvider },
  );
  t.after(unmount);
  await act(async () => undefined);
  assert.equal(result.current.entry.kind, "publication");
  assert.equal(result.current.liveStart?.state, "idle");
  assert.deepEqual(calls, []);

  await act(async () => result.current.liveStart?.start());
  assert.deepEqual(calls, [
    {
      call: "POST view-sandboxes",
      body: { reference: { kind: "branch", name: "topic" }, commit },
    },
  ]);
});

test("stored Props on a pull request wait for its matching route row", async (t) => {
  const { calls } = backend(
    t,
    viewSandbox({ state: "starting", step: "cloning", link: null }),
  );
  const ref = { kind: "pull-request", number: 14 } as const;
  const { result, rerender, unmount } = renderHook(
    ({ rows }) =>
      useViewerEntry(
        {
          projectId: stored.projectId,
          ref,
          commit,
          publishingAllowed: true,
          viewSandbox: true,
        },
        { kind: "off" },
        { status: "ready", value: { items: rows, truncated: false } },
        true,
        false,
        true,
      ),
    { initialProps: { rows: [pullRow({ number: 15 })] } },
  );
  t.after(unmount);
  await act(async () => undefined);
  const withoutMatch = result.current;
  assert.equal(withoutMatch.entry.kind, "publication");
  assert.equal(withoutMatch.liveStart, undefined);

  rerender({ rows: [pullRow({ number: 15 }), pullRow({ number: 14 })] });
  assert.equal(result.current.liveStart?.state, "idle");
  await act(async () => result.current.liveStart?.start());
  assert.deepEqual(calls, [
    { call: "POST view-sandboxes", body: { reference: ref, commit } },
  ]);
});
