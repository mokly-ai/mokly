import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewSandbox } from "../../data/view-sandboxes";
import type { ViewerEntry } from "../../viewer/entry";
import { stageCommit } from "../../viewer/stage-commit";

import { agentBranch } from "./agent-fixtures";
import { build } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * The commit on the stage, whose History row says Current and which History
 * pins when its page does not hold it.
 */

const stored = "1111111111111111111111111111111111111111";
const pinned = "2222222222222222222222222222222222222222";
const checkedOut = "3333333333333333333333333333333333333333";

/** A view sandbox of `topic` that checked out `headSha`. */
function sandbox(headSha: string | null): ViewSandbox {
  return {
    id: "view",
    projectId: "project",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    headSha,
    sandbox: { state: "running", step: null, link: null },
  };
}

/** The stage of a view sandbox, pinned to `commit` or following the head. */
function viewSandbox(commit: string | null, headSha: string | null) {
  return {
    kind: "view-sandbox",
    reference: { kind: "branch", name: "topic" },
    commit,
    sandbox: { kind: "live", sandbox: sandbox(headSha) },
  } as const satisfies ViewerEntry;
}

test("the stage's commit is its stored render's, its build's or its view sandbox's", () => {
  const ready = {
    kind: "publication",
    publication: publication({ headSha: stored }),
  } as const;
  assert.equal(stageCommit(ready, undefined), stored);
  const failed = build({ id: "b-1", headSha: pinned, state: "failed" });
  const onBuild = { kind: "build", buildId: "b-1", route: true } as const;
  assert.equal(stageCommit(onBuild, failed), pinned);
  // Until the build's read answers, the stage names no commit.
  assert.equal(stageCommit(onBuild, undefined), undefined);
  assert.equal(stageCommit(viewSandbox(pinned, checkedOut), undefined), pinned);
  assert.equal(
    stageCommit(viewSandbox(null, checkedOut), undefined),
    checkedOut,
  );
  assert.equal(stageCommit(viewSandbox(null, null), undefined), undefined);
});

test("an agent branch's live screens have no commit, and its stored screens have theirs", () => {
  const branch = agentBranch();
  assert.equal(
    stageCommit(
      { kind: "agent-branch", branch, stage: { kind: "live" } },
      undefined,
    ),
    undefined,
  );
  const shown = {
    kind: "agent-branch",
    branch,
    stage: {
      kind: "publication",
      publication: publication({ headSha: stored }),
    },
  } as const;
  assert.equal(stageCommit(shown, undefined), stored);
});
