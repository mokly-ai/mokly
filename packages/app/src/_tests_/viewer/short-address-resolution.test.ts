import "../dom";

import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import type { Middleware } from "openapi-fetch";
import { useEffect } from "react";

import { api } from "../../api/client";
import type { Publication } from "../../api/types";
import { branchPath } from "../../navigation/paths";
import { useViewerLatest } from "../../screens/viewer/view-latest";
import type { ViewerAddress } from "../../viewer/entry";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

import { removed } from "./fixtures";
import { referenceEntryFixture, shownId } from "./reference-entry-fixture";

declare const happyDOM: DetachedWindowAPI;
const main = { kind: "branch", name: "main" } as const;

test("a branch address shows its new resolution and resolves again after another reference", async (t) => {
  const app = referenceEntryFixture(t);
  const topic = { kind: "branch", name: "topic" } as const;
  const draft = { kind: "branch", name: "draft" } as const;
  app.publish("p1", main);
  app.publish("t1", topic);
  const address = (
    ref: typeof main | typeof topic | typeof draft,
    allowed = true,
  ) =>
    ({
      projectId: app.projectId,
      ref,
      publishingAllowed: allowed,
    }) satisfies ViewerAddress;
  const hook = renderHook(
    ({ at }: { at: ViewerAddress }) => useViewerEntry(at, { kind: "off" }),
    { initialProps: { at: address(main) } },
  );
  t.after(hook.unmount);
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p1");

  app.publish("p2", main);
  // The plan is part of the entry's key, so its change resolves again.
  hook.rerender({ at: address(main, false) });
  assert.equal(hook.result.current.entry.kind, "loading");
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p2");
  assert.deepEqual(app.reads, [
    "branches",
    "publication:p1",
    "branches",
    "publication:p2",
  ]);

  // Returning from another reference resolves the branch again.
  hook.rerender({ at: address(draft, false) });
  await act(async () => undefined);
  assert.equal(hook.result.current.entry.kind, "unpublished");
  app.publish("p3", main);
  hook.rerender({ at: address(main, false) });
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p3");

  hook.rerender({ at: address(topic, false) });
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "t1");
});

/** Answer selected publication reads before the project fixture sees them. */
function interceptPublications(
  t: TestContext,
  answer: (id: string) => Response | Promise<Response> | undefined,
) {
  const http: Middleware = {
    onRequest({ schemaPath, params }) {
      if (
        schemaPath === "/v1/projects/{projectId}/publications/{publicationId}"
      ) {
        return answer(String(params.path?.publicationId));
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
}

async function mountBranchViewer(t: TestContext, projectId: string) {
  const project = {
    id: projectId,
    workspaceSlug: "workspace",
    slug: "project",
  };
  const commits: string[] = [];
  const hook = renderHook(() => {
    const resolved = useViewerEntry(
      { projectId, ref: main, publishingAllowed: true },
      { kind: "off" },
    );
    useViewerLatest({
      project,
      entry: resolved.entry,
      publicationRef: main,
      agentLatest: resolved.onLatest,
      fixed: false,
      showNewer: resolved.showNewer,
      follow: () => assert.fail("The branch stays at its address"),
    });
    const id = shownId(resolved.entry);
    useEffect(() => {
      if (id !== undefined) commits.push(id);
    }, [id]);
    return resolved;
  });
  t.after(hook.unmount);
  await act(async () => undefined);
  return { hook, commits };
}

test("a failed publication read keeps the branch stage and snapshot until the next check", async (t) => {
  let failed = 0;
  interceptPublications(t, (id) => {
    if (id === "p2" && failed === 0) {
      failed += 1;
      return new Response(null, { status: 503 });
    }
  });
  const app = referenceEntryFixture(t);
  app.publish("p1", main);
  const href = branchPath("workspace", "project", main.name);
  happyDOM.setURL(
    `https://app.example${href}&catalogueSnapshot=${removed.snapshotId}`,
  );
  const search = window.location.search;
  const { hook } = await mountBranchViewer(t, app.projectId);
  assert.equal(shownId(hook.result.current.entry), "p1");

  app.publish("p2", main);
  await app.tick(60_000);
  assert.equal(failed, 1);
  assert.equal(shownId(hook.result.current.entry), "p1");
  assert.equal(window.location.search, search);

  await app.tick(60_000);
  assert.equal(shownId(hook.result.current.entry), "p2");
  assert.deepEqual(app.reads, [
    "branches",
    "publication:p1",
    "branches",
    "branches",
    "branches",
    "publication:p2",
    "branches",
  ]);
});

test("a branch resolution stops checks and keeps its answer when an older check finishes", async (t) => {
  const check = Promise.withResolvers<Publication>();
  const resolution = Promise.withResolvers<Publication>();
  const requested: string[] = [];
  interceptPublications(t, (id) => {
    const read = id === "p2" ? check : id === "p3" ? resolution : undefined;
    if (!read) return;
    requested.push(id);
    return read.promise.then((publication) => Response.json(publication));
  });
  const app = referenceEntryFixture(t);
  app.publish("p1", main);
  const { hook, commits } = await mountBranchViewer(t, app.projectId);
  assert.equal(shownId(hook.result.current.entry), "p1");

  const older = app.publish("p2", main);
  await app.tick(60_000);
  assert.deepEqual(requested, ["p2"]);

  const newest = app.publish("p3", main);
  await act(async () => hook.result.current.reload());
  assert.deepEqual(requested, ["p2", "p3"]);
  const reads = [...app.reads];
  await app.tick(60_000);
  assert.deepEqual(app.reads, reads);

  await act(async () => resolution.resolve(newest));
  assert.equal(shownId(hook.result.current.entry), "p3");
  assert.deepEqual(app.reads, [...reads, "branches"]);

  await act(async () => check.resolve(older));
  assert.equal(shownId(hook.result.current.entry), "p3");
  assert.deepEqual(commits, ["p1", "p3"]);
});
