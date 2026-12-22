import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { branchPath } from "../../navigation/paths";
import type { ViewerAddress } from "../../viewer/entry";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

import { agentEntryFixture } from "./agent-entry-fixture";

/** An ordinary branch's viewer, at one commit of it when `commit` names one. */
async function viewerAt(t: TestContext, commit?: string) {
  const app = agentEntryFixture(t);
  const first = app.save("first");
  const { projectId, name } = app.state.branch;
  const address: ViewerAddress = {
    projectId,
    ref: { kind: "branch", name },
    commit,
    publishingAllowed: true,
    viewSandbox: false,
  };
  const project = { id: projectId, workspaceSlug: "acme", slug: "web" };
  const followed: string[] = [];
  const follow = (href: string) => void followed.push(href);
  const { result, unmount } = renderHook(() => {
    const viewer = useViewerEntry(address, { kind: "off" }, undefined, true);
    const { entry, reload } = viewer;
    const latest = useViewLatest(project, entry, address, { follow, reload });
    return { entry, latest };
  });
  t.after(unmount);
  await act(async () => undefined);
  return { app, first, name, result, followed };
}

test("a branch's address keeps its publication as the branch moves, and View latest shows the new one at that address", async (t) => {
  const { app, first, result, followed } = await viewerAt(t);
  const shown = { kind: "publication", publication: first };
  assert.deepEqual(result.current.entry, shown);

  const next = app.save("next");
  await app.tick(latestPollIntervalMs);
  assert.deepEqual(result.current.entry, shown);
  await act(async () => result.current.latest?.());

  assert.deepEqual(result.current.entry, {
    kind: "publication",
    publication: next,
  });
  assert.equal(result.current.latest, undefined);
  assert.deepEqual(followed, []);
});

test("View latest at one commit opens the branch's own address", async (t) => {
  const commit = "76d15b689ce73bad1e39aa6323368134c7785b1e";
  const { app, name, result, followed } = await viewerAt(t, commit);
  app.save("next");
  await app.tick(latestPollIntervalMs);
  await act(async () => result.current.latest?.());
  assert.deepEqual(followed, [branchPath("acme", "web", name)]);
});
