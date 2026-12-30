import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import type { PullRequest } from "../../../api/types";
import type { CommentThreadReference } from "../../../data/comments";
import { useCommentPullState } from "../../../viewer/comments/use-comments-reads";
import { project } from "../stage-view-fixtures";

/*
 * The line in the composer's place states the pull request of the shown
 * publication, which the address does not have to name.
 */
type Addressed = Pick<PullRequest, "number" | "state">;
const merged: Addressed = { number: 7, state: "merged" };

function stateOf(reference: CommentThreadReference, pullRequest?: Addressed) {
  return renderHook(() =>
    useCommentPullState({
      project,
      reference,
      pullRequest,
      shown: false,
    }),
  ).result.current;
}

test("a publication that takes comments keeps the composer at the address of a merged pull request", () => {
  assert.equal(stateOf({ kind: "branch", name: "main" }, merged), undefined);
});

test("the addressed pull request closes the composer only of its own publication", () => {
  assert.equal(stateOf({ kind: "pull-request", number: 7 }, merged), "merged");
  assert.equal(stateOf({ kind: "pull-request", number: 8 }, merged), undefined);
});
