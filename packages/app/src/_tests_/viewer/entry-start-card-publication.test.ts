import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { everyPullRequest } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import type { ViewSandbox } from "../../data/view-sandboxes";
import type { ViewerEntry } from "../../viewer/entry";
import { startCardPublicationMs } from "../../viewer/start-card-publication";
import { useViewSandboxReader } from "../../viewer/use-view-sandbox";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

import { pullRow } from "./build-fixtures";
import { publication } from "./fixtures";

const reference = { kind: "pull-request", number: 14 } as const;
const commit = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const ready = publication({ id: "on-main", branch: "main", headSha: commit });
const { projectId } = ready;

const starting: ViewSandbox["sandbox"] = {
  state: "starting",
  step: "cloning",
  link: null,
};
const running: ViewSandbox["sandbox"] = {
  state: "running",
  step: null,
  link: { id: "link", online: true, serve: "ready" },
};

function readyPage() {
  return Response.json({ items: [ready], nextCursor: null });
}

async function open(
  t: TestContext,
  initial = starting,
  pinned?: string,
  repositoryConnected = true,
  observedHead: string | null = commit,
) {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.getter(document, "visibilityState", () => "visible");
  const calls: string[] = [];
  const publicationCommits: (string | null)[] = [];
  const sandbox = (state: ViewSandbox["sandbox"]): ViewSandbox => ({
    id: "view",
    projectId,
    reference,
    commit: pinned ?? observedHead,
    headSha: commit,
    sandbox: state,
  });
  let readSandbox: () => Response | Promise<Response> = () =>
    Response.json(sandbox(initial));
  let readPublications: () => Response | Promise<Response> = () =>
    Response.json({ items: [], nextCursor: null });
  const http: Middleware = {
    onRequest({ request, schemaPath }) {
      const last = schemaPath.split("/").at(-1);
      calls.push(`${request.method} ${last}`);
      if (last === "pull-requests") {
        return Response.json({
          items: [pullRow({ headSha: observedHead })],
          nextCursor: null,
        });
      }
      if (last === "publications") {
        publicationCommits.push(
          new URL(request.url).searchParams.get("commit"),
        );
        return readPublications();
      }
      if (last === "view-sandboxes") return Response.json(sandbox(initial));
      if (last === "{viewSandboxId}") return readSandbox();
      if (last === "reader") return new Response(null, { status: 204 });
      return new Response(null, { status: 500 });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const { result, unmount, rerender } = renderHook(
    ({ installed }) => {
      const pulls = useResource(
        () => everyPullRequest(projectId),
        "viewer-pulls:" + projectId,
      );
      const entry = useViewerEntry(
        {
          projectId,
          ref: reference,
          commit: pinned,
          publishingAllowed: true,
          viewSandbox: true,
        },
        { kind: "off" },
        pulls.state,
        repositoryConnected,
        false,
        true,
      );
      useViewSandboxReader(projectId, installed);
      return entry;
    },
    { initialProps: { installed: undefined as string | undefined } },
  );
  t.after(unmount);
  await act(async () => undefined);
  return {
    result,
    calls,
    publicationCommits,
    sandbox,
    install: (id: string) => act(async () => rerender({ installed: id })),
    readSandbox(next: typeof readSandbox) {
      readSandbox = next;
    },
    readPublications(next: typeof readPublications) {
      readPublications = next;
    },
    async showTab() {
      await act(async () =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
    },
    async tick(ms: number) {
      await act(async () => t.mock.timers.tick(ms));
    },
  };
}

function stage(entry: ViewerEntry) {
  assert.equal(entry.kind, "view-sandbox");
  return entry.sandbox;
}

const published = { kind: "publication", publication: ready, reference };

test("the start card shows the polled publication without resolving the cached pull request row again", async (t) => {
  const viewer = await open(t);
  assert.equal(stage(viewer.result.current.entry).kind, "starting");
  assert.deepEqual(viewer.calls, ["GET pull-requests", "POST view-sandboxes"]);

  const lateSandbox = Promise.withResolvers<Response>();
  viewer.readSandbox(() => lateSandbox.promise);
  viewer.readPublications(readyPage);
  await viewer.showTab();
  assert.deepEqual(viewer.publicationCommits, [commit]);
  assert.deepEqual(viewer.result.current.entry, published);

  const calls = viewer.calls.length;
  await act(async () =>
    lateSandbox.resolve(Response.json(viewer.sandbox(running))),
  );
  await viewer.showTab();
  await viewer.tick(60_000);
  assert.deepEqual(viewer.calls.slice(calls), []);
  assert.equal(
    viewer.calls.filter((call) => call === "GET pull-requests").length,
    1,
  );
  assert.deepEqual(viewer.result.current.entry, published);
});

test("the publication poll cannot replace live screens when its answer comes late", async (t) => {
  const viewer = await open(t);
  const latePublication = Promise.withResolvers<Response>();
  viewer.readPublications(() => latePublication.promise);
  await viewer.showTab();
  assert.deepEqual(viewer.publicationCommits, [commit]);
  assert.equal(stage(viewer.result.current.entry).kind, "starting");

  const live = viewer.sandbox(running);
  viewer.readSandbox(() => Response.json(live));
  await viewer.tick(3_000);
  assert.deepEqual(stage(viewer.result.current.entry), {
    kind: "live",
    sandbox: live,
  });
  assert.equal(viewer.calls.includes("POST reader"), false);
  await viewer.install(live.id);
  assert.equal(viewer.calls.at(-1), "POST reader");

  const calls = viewer.calls.length;
  await act(async () => latePublication.resolve(readyPage()));
  assert.deepEqual(stage(viewer.result.current.entry), {
    kind: "live",
    sandbox: live,
  });
  assert.deepEqual(viewer.calls.slice(calls), []);
});

test("a failed start card at a pinned commit shows the publication from its next poll", async (t) => {
  const viewer = await open(
    t,
    { state: "lost", step: null, link: null },
    commit,
  );
  assert.deepEqual(stage(viewer.result.current.entry), { kind: "failed" });
  assert.deepEqual(viewer.publicationCommits, [commit]);

  viewer.readPublications(readyPage);
  await viewer.tick(startCardPublicationMs);
  assert.deepEqual(viewer.publicationCommits, [commit, commit]);
  assert.deepEqual(viewer.result.current.entry, published);
});

test("a repository card uses the reference head when no sandbox could check it out", async (t) => {
  const viewer = await open(t, starting, undefined, false);
  assert.deepEqual(stage(viewer.result.current.entry), { kind: "repository" });
  assert.deepEqual(viewer.calls, ["GET pull-requests"]);

  viewer.readPublications(readyPage);
  await viewer.tick(startCardPublicationMs);
  assert.deepEqual(viewer.publicationCommits, [commit]);
  assert.deepEqual(viewer.result.current.entry, published);
});

test("a held publication of the checked-out head replaces its failed card", async (t) => {
  const viewer = await open(t);
  const held = Promise.withResolvers<Response>();
  viewer.readPublications(() => held.promise);
  await viewer.showTab();
  assert.deepEqual(viewer.publicationCommits, [commit]);
  assert.equal(stage(viewer.result.current.entry).kind, "starting");

  viewer.readSandbox(() =>
    Response.json(viewer.sandbox({ state: "lost", step: null, link: null })),
  );
  await viewer.tick(3_000);
  assert.deepEqual(stage(viewer.result.current.entry), { kind: "failed" });

  await act(async () => held.resolve(readyPage()));
  assert.deepEqual(viewer.result.current.entry, published);
});

test("a held publication cannot replace the start card of a different head", async (t) => {
  const viewer = await open(t, starting, undefined, true, null);
  const held = Promise.withResolvers<Response>();
  viewer.readPublications(() => held.promise);
  await viewer.showTab();
  assert.deepEqual(viewer.publicationCommits, [commit]);

  const sandbox = {
    ...viewer.sandbox(starting),
    headSha: "b2c3d4e5f60718293a4b5c6d7e8f9012345678a1",
  };
  viewer.readSandbox(() => Response.json(sandbox));
  await viewer.tick(3_000);
  assert.deepEqual(stage(viewer.result.current.entry), {
    kind: "starting",
    sandbox,
  });

  await act(async () => held.resolve(readyPage()));
  assert.deepEqual(stage(viewer.result.current.entry), {
    kind: "starting",
    sandbox,
  });
});
