import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { everyPullRequest } from "../../data/publications";
import {
  projectResourceScope,
  ResourceInvalidationProvider,
} from "../../data/resource-invalidation";
import { useResource } from "../../data/use-resource";
import { branchPath, referencePath } from "../../navigation/paths";
import type { ViewerAddress } from "../../viewer/entry";
import { shownRef } from "../../viewer/entry-parts";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

import { agentEntryFixture } from "./agent-entry-fixture";
import { buildPullRequest } from "./build-fixtures";

type Fixture = ReturnType<typeof agentEntryFixture>;

/**
 * An ordinary branch's viewer, or the one that `named` names, on its first
 * publication. `before` changes the project or the tab before the page opens.
 */
async function viewerAt(
  t: TestContext,
  named: Partial<ViewerAddress> = {},
  before?: (app: Fixture) => void | Promise<void>,
) {
  const app = agentEntryFixture(t);
  const first = app.save("first");
  await before?.(app);
  const { projectId, name } = app.state.branch;
  const address: ViewerAddress = {
    projectId,
    ref: { kind: "branch", name },
    publishingAllowed: true,
    viewSandbox: false,
    ...named,
  };
  const project = {
    id: projectId,
    workspaceSlug: "acme",
    slug: "web",
    repositoryConnected: true,
    publishingAllowed: true,
  };
  const followed: string[] = [];
  const follow = (href: string) => void followed.push(href);
  const wrapper = ResourceInvalidationProvider;
  const { result, unmount } = renderHook(
    () => {
      const listed = address.ref?.kind === "pull-request";
      const { state } = useResource(
        () => everyPullRequest(projectId),
        "viewer-pulls:" + projectId,
        listed,
        [projectResourceScope(projectId)],
      );
      const pulls = listed ? state : undefined;
      const viewer = useViewerEntry(
        address,
        { kind: "off" },
        pulls,
        true,
        true,
        false,
      );
      const { entry, reload } = viewer;
      const shown = {
        ref: shownRef(address.ref, entry),
        commit: address.commit,
        viewSandbox: address.viewSandbox,
        ofProject: address.ref === undefined,
      };
      const { offer: latest } = useViewLatest(
        project,
        entry,
        shown,
        { follow, reload },
        false,
      );
      return { entry, latest };
    },
    { wrapper },
  );
  t.after(unmount);
  await act(async () => undefined);
  return { app, first, name, result, followed };
}

/** The commit of the reference's newer publication. */
const nextSha = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

const references: [string, Partial<ViewerAddress>][] = [
  ["a project", { ref: undefined }],
  ["a branch", {}],
  [
    "a pull request",
    { ref: { kind: "pull-request", number: buildPullRequest.number } },
  ],
];
for (const [title, named] of references)
  test(`${title}'s address keeps its publication as the reference moves, and View latest shows the new one at that address`, async (t) => {
    const { app, first, name, result, followed } = await viewerAt(t, named);
    // A project address names no branch, so its entry does.
    const own =
      "ref" in named && named.ref === undefined
        ? { reference: { kind: "branch", name } }
        : {};
    const shown = { kind: "publication", publication: first, ...own };
    assert.deepEqual(result.current.entry, shown);

    const next = app.save("next", undefined, nextSha);
    await app.tick(latestPollIntervalMs);
    assert.deepEqual(result.current.entry, shown);
    assert.deepEqual(result.current.latest?.state, "ready");
    await act(async () => result.current.latest?.open?.());

    assert.deepEqual(result.current.entry, {
      kind: "publication",
      publication: next,
      ...own,
    });
    assert.equal(result.current.latest, undefined);
    assert.deepEqual(followed, []);
  });

test("View latest at one commit opens the branch's own address", async (t) => {
  const commit = "76d15b689ce73bad1e39aa6323368134c7785b1e";
  const { app, name, result, followed } = await viewerAt(t, { commit });
  app.save("next", undefined, nextSha);
  await app.tick(latestPollIntervalMs);
  await act(async () => result.current.latest?.open?.());
  assert.deepEqual(followed, [branchPath("acme", "web", name)]);
});

test("View latest opens the offered commit when the ready alias still shows another commit", async (t) => {
  const { app, first, name, result, followed } = await viewerAt(t, {
    commit: "76d15b689ce73bad1e39aa6323368134c7785b1e",
  });
  app.state.observedHead = nextSha;
  app.save("next", "other-branch", nextSha);
  await app.tick(latestPollIntervalMs);
  assert.deepEqual(result.current.entry, {
    kind: "publication",
    publication: first,
  });
  assert.equal(result.current.latest?.state, "ready");
  await act(async () => result.current.latest?.open?.());
  assert.deepEqual(followed, [
    referencePath("acme", "web", { kind: "branch", name }, nextSha),
  ]);
});

/** A newer commit of the branch is ready before the page opens. */
function alreadyMoved(app: Fixture) {
  app.state.observedHead = nextSha;
  app.save("next", "other-branch", nextSha);
}
const oldCommit = { commit: "76d15b689ce73bad1e39aa6323368134c7785b1e" };

test("an old commit's address offers View latest as it opens, before a poll is due", async (t) => {
  const { result } = await viewerAt(t, oldCommit, alreadyMoved);
  assert.equal(result.current.latest?.sha, nextSha.slice(0, 7));
  assert.equal(result.current.latest?.state, "ready");
});

test("an old commit's address that opens in a hidden tab asks once the tab shows", async (t) => {
  const { app, result } = await viewerAt(t, oldCommit, async (app) => {
    alreadyMoved(app);
    await app.showTab(false);
  });
  const offered = () => result.current.latest?.state;
  await app.tick(latestPollIntervalMs);
  assert.equal(offered(), undefined);
  await app.showTab(true);
  assert.equal(offered(), "ready");
});

test("a newer publication of the shown commit offers nothing", async (t) => {
  const { app, result } = await viewerAt(t);
  app.save("again");
  await app.tick(latestPollIntervalMs);
  assert.equal(result.current.latest, undefined);
});
