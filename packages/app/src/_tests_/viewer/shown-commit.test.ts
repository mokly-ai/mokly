import assert from "node:assert/strict";
import { test } from "node:test";

import type { PullRequest } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import type { ViewSandbox } from "../../data/view-sandboxes";
import type { ViewerEntry } from "../../viewer/entry";
import { shownCommit } from "../../viewer/shown-commit";

import { agentBranch } from "./agent-fixtures";
import { publication, pullRequest } from "./fixtures";

const stored = "76d15b689ce73bad1e39aa6323368134c7785b1e";
const checkedOut = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

function sandbox(headSha: string | null): ViewSandbox {
  return {
    id: "view-sandbox",
    projectId: "project",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    headSha,
    sandbox: { state: "running", step: null, link: null },
  };
}

function live(headSha: string | null): ViewerEntry {
  return {
    kind: "view-sandbox",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    sandbox: { kind: "live", sandbox: sandbox(headSha) },
  };
}

test("stored screens name the address's reference when another reference uploaded the commit", () => {
  const entry: ViewerEntry = {
    kind: "publication",
    publication: publication({
      branch: "feature",
      pullRequest: { ...pullRequest(), number: 42 },
    }),
  };
  const names = (reference?: PublicationRef, row?: PullRequest) => {
    const shown = shownCommit({ entry, reference, pullRequest: row });
    return shown && [shown.branch, shown.pullRequest, shown.commit];
  };
  assert.deepEqual(names(), ["feature", 42, stored]);
  assert.deepEqual(names({ kind: "branch", name: "main" }), [
    "main",
    null,
    stored,
  ]);
  assert.deepEqual(
    names(
      { kind: "pull-request", number: 4 },
      pullRequest({ branch: "copy", number: 4 }),
    ),
    ["copy", 4, stored],
  );
  assert.equal(names({ kind: "pull-request", number: 4 }), undefined);
});

test("a view sandbox's live screens name the commit that it checked out, and none before", () => {
  assert.deepEqual(
    shownCommit({
      entry: live(checkedOut),
      reference: undefined,
      pullRequest: undefined,
    }),
    {
      reference: { kind: "branch", name: "topic" },
      branch: "topic",
      pullRequest: null,
      commit: checkedOut,
      agentBranch: false,
    },
  );
  assert.equal(
    shownCommit({
      entry: live(null),
      reference: undefined,
      pullRequest: undefined,
    }),
    null,
  );
  const starting: ViewerEntry = {
    kind: "view-sandbox",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    sandbox: { kind: "starting" },
  };
  assert.equal(
    shownCommit({
      entry: starting,
      reference: undefined,
      pullRequest: undefined,
    }),
    null,
  );
});

test("an agent branch names its own branch, with no commit on its live screens", () => {
  const branch = agentBranch();
  const at = (stage: Extract<ViewerEntry, { kind: "agent-branch" }>["stage"]) =>
    shownCommit({
      entry: { kind: "agent-branch", branch, stage },
      reference: { kind: "branch", name: branch.name },
      pullRequest: undefined,
    });
  assert.deepEqual(at({ kind: "live" }), {
    reference: { kind: "branch", name: "agent/topic" },
    branch: "agent/topic",
    pullRequest: null,
    commit: null,
    agentBranch: true,
  });
  assert.equal(
    at({ kind: "publication", publication: publication() })?.commit,
    stored,
  );
});

test("a stage that resolves names nothing yet, and one with no screens names no place", () => {
  const none = { reference: undefined, pullRequest: undefined };
  assert.equal(shownCommit({ entry: { kind: "loading" }, ...none }), undefined);
  assert.equal(shownCommit({ entry: { kind: "missing" }, ...none }), null);
  assert.equal(
    shownCommit({
      entry: {
        kind: "publication",
        publication: publication({ state: "failed" }),
      },
      ...none,
    }),
    null,
  );
});

test("the live screens of a prop edit name the reference and the commit of the stored screens under them", () => {
  const shownPublication = publication({
    branch: "feature",
    pullRequest: { ...pullRequest(), number: 42 },
  });
  const storedEntry: ViewerEntry = {
    kind: "publication",
    publication: shownPublication,
  };
  const liveEntry: ViewerEntry = {
    kind: "view-sandbox",
    reference: { kind: "pull-request", number: 42 },
    commit: stored,
    sandbox: {
      kind: "live",
      sandbox: { ...sandbox(stored), commit: stored },
    },
    stored: shownPublication,
  };
  const none = { reference: undefined, pullRequest: undefined };
  const before = shownCommit({ entry: storedEntry, ...none });
  assert.equal(before?.commit, stored);
  assert.deepEqual(shownCommit({ entry: liveEntry, ...none }), before);
});
