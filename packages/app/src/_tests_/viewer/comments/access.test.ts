import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import type { ApiReason } from "../../../api/reasons";
import type { Project } from "../../../api/types";
import { commentsAccess, probeAnswer } from "../../../viewer/comments/access";
import { thread } from "../../data/comment-fixtures";
import { session } from "../../session/fixture";
import { publication } from "../fixtures";
import { project as privateProject } from "../stage-view-fixtures";

/** A public project whose reads prove no member access for the reader. */
const reviewed: Project = {
  ...privateProject,
  visibility: "public",
  canAdmin: false,
  canComment: false,
  canStartAgents: false,
};

function refused(reason: ApiReason) {
  return {
    status: "error" as const,
    error: new ApiError({
      code: "not-found",
      reason,
      message: "Refused",
      requestId: "request",
      status: 404,
    }),
  };
}

function access(over: Partial<Parameters<typeof commentsAccess>[0]> = {}) {
  return commentsAccess({
    session: session(true),
    project: reviewed,
    publication: publication(),
    agentStage: false,
    probe: undefined,
    ...over,
  });
}

test("the project read or a readable private project proves member access", () => {
  assert.equal(
    access({ project: { ...reviewed, canStartAgents: true } }),
    "shown",
  );
  assert.equal(
    access({ project: { ...reviewed, visibility: "private" } }),
    "shown",
  );
  assert.equal(
    access({ session: { ...session(true), workspaceIds: ["workspace"] } }),
    "shown",
  );
});

test("on a public project the first list read is the probe, and nothing shows until it answers", () => {
  assert.equal(access(), "probing");
  assert.equal(access({ probe: "member" }), "shown");
  assert.equal(access({ probe: "none" }), "hidden");
});

test("comments need a ready publication outside an agent branch's stage", () => {
  const member = { ...reviewed, canStartAgents: true };
  assert.equal(access({ project: member, publication: undefined }), "hidden");
  assert.equal(
    access({ project: member, publication: publication({ state: "failed" }) }),
    "hidden",
  );
  assert.equal(access({ project: member, agentStage: true }), "hidden");
});

test("a reader who is not signed in sees no comments, and no probe runs", () => {
  assert.equal(access({ session: undefined }), "hidden");
  assert.equal(access({ session: undefined, probe: "member" }), "hidden");
  assert.equal(
    access({
      session: undefined,
      project: { ...reviewed, canStartAgents: true },
    }),
    "hidden",
  );
});

test("the probe reads member from a list, and none only from not-found or scope-missing", () => {
  assert.equal(probeAnswer(undefined), undefined);
  assert.equal(probeAnswer({ status: "loading" }), undefined);
  assert.equal(probeAnswer({ status: "ready", value: [thread()] }), "member");
  assert.equal(probeAnswer(refused("not-found")), "none");
  assert.equal(probeAnswer(refused("scope-missing")), "none");
  assert.equal(probeAnswer(refused("unavailable")), undefined);
});
