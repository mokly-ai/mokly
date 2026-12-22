import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import { unpublishedStage } from "../../viewer/stage-view-decision";

import { project, building, owner, reviewer } from "./stage-view-fixtures";

test("a private unpublished project waits for its workspace ownership", () => {
  assert.equal(
    unpublishedStage(project, { status: "loading" }, false).kind,
    "pending-workspace",
  );
});

test("a private unpublished project reports an unreadable workspace", () => {
  const error = new ApiError({
    code: "unavailable",
    reason: "unavailable",
    message: "Try again shortly.",
    requestId: "request-1",
    status: 503,
  });
  assert.deepEqual(
    unpublishedStage(project, { status: "error", error }, false),
    {
      kind: "unreadable-workspace",
      error,
    },
  );
});

test("a project-only administrator with the capability has nothing to show", () => {
  const error = new ApiError({
    code: "not-found",
    reason: "not-found",
    message: "Not found.",
    requestId: "request-2",
    status: 404,
  });
  assert.deepEqual(
    unpublishedStage(
      { ...project, publishingAllowed: true },
      { status: "error", error },
      false,
    ),
    { kind: "nothing" },
  );
});

test("a project-only administrator without the capability asks an owner", () => {
  const error = new ApiError({
    code: "not-found",
    reason: "not-found",
    message: "Not found.",
    requestId: "request-3",
    status: 404,
  });
  assert.deepEqual(
    unpublishedStage(project, { status: "error", error }, false),
    { kind: "plan-required", canUpgrade: false },
  );
});

test("an open reference the plan allows has nothing to show, for every reader", () => {
  // A member's view sandbox answers before this card, so the card offers no
  // way to publish, no wait for someone who can, and no setup.
  const unable = {
    ...building,
    buildsAvailable: false,
    canRequestBuilds: false,
  };
  const reader = { closed: undefined, fork: false };
  for (const each of [building, reviewer, unable])
    for (const pullRequest of [false, true])
      assert.deepEqual(unpublishedStage(each, owner, pullRequest, reader), {
        kind: "nothing",
      });
  // The standalone entry of a project with no branch reads the same.
  assert.deepEqual(unpublishedStage(building, owner, false), {
    kind: "nothing",
  });
});

test("the Team card comes first whenever the plan refuses", () => {
  const refused = { ...building, publishingAllowed: false };
  const reader = { closed: undefined, fork: false };
  for (const pullRequest of [false, true])
    assert.deepEqual(unpublishedStage(refused, owner, pullRequest, reader), {
      kind: "plan-required",
      canUpgrade: true,
    });
});
