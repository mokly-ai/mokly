import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import type { Publication, PullRequest } from "../../../api/types";
import { useReadOnlyState } from "../../../viewer/comments/use-comments-reads";
import { publication } from "../fixtures";
import { project } from "../stage-view-fixtures";

/*
 * The line in the composer's place states the pull request of the shown
 * publication, which the address does not have to name.
 */
type Addressed = Pick<PullRequest, "number" | "state">;
const merged: Addressed = { number: 7, state: "merged" };

function lineOf(shown: Partial<Publication>, pullRequest?: Addressed) {
  return renderHook(() =>
    useReadOnlyState({
      project,
      publication: { ...publication(), ...shown },
      pullRequest,
      shown: false,
    }),
  ).result.current;
}

test("a publication that takes comments keeps the composer at the address of a merged pull request", () => {
  assert.equal(lineOf({ canComment: true, pullRequest: null }, merged), null);
});

test("the addressed pull request closes the composer only of its own publication", () => {
  const { pullRequest } = publication();
  const own = { ...pullRequest, number: 7 } as Publication["pullRequest"];
  const other = { ...pullRequest, number: 8 } as Publication["pullRequest"];
  const closed = { canComment: false };
  assert.equal(lineOf({ ...closed, pullRequest: own }, merged), "merged");
  assert.equal(lineOf({ ...closed, pullRequest: other }, merged), null);
});
