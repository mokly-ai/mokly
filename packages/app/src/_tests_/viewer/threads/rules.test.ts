import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import type { ApiReason } from "../../../api/reasons";
import type { Project, PullRequest } from "../../../api/types";
import { threadAge } from "../../../viewer/threads/age";
import { changeRows } from "../../../viewer/threads/branches";
import type { StartBranch } from "../../../viewer/threads/branches";
import { refusesCreate } from "../../../viewer/threads/new-thread-state";
import {
  branchOf,
  showsThreads,
  threadOfBranch,
} from "../../../viewer/threads/shown";
import { thread } from "../../data/thread-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { pullRow } from "../build-fixtures";
import { publication } from "../fixtures";
import { building, reviewer } from "../stage-view-fixtures";

test("the age of a thread is its largest whole unit, and weeks from the third", () => {
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const at = "2026-12-09T12:00:00Z";
  const cases: [number, string][] = [
    [-minute, "now"],
    [minute - 1, "now"],
    [minute, "1m"],
    [59 * minute, "59m"],
    [hour, "1h"],
    [23 * hour, "23h"],
    [day, "1d"],
    [20 * day, "20d"],
    [21 * day, "3w"],
  ];
  for (const [ago, says] of cases)
    assert.equal(threadAge(at, Date.parse(at) + ago), says);
});

test("the shown branch comes from the address, then from the publication, and a fork's pull request has none", () => {
  const pull = (over: Partial<PullRequest> = {}): PullRequest =>
    pullRow({ number: 8, branch: "topic", fork: false, ...over });
  const eight = { kind: "pull-request", number: 8 } as const;
  const none = undefined;
  assert.equal(
    branchOf({ kind: "branch", name: "topic" }, none, none),
    "topic",
  );
  assert.equal(branchOf(eight, none, pull()), "topic");
  assert.equal(branchOf(eight, none, pull({ fork: true })), undefined);
  assert.equal(branchOf(eight, none, undefined), undefined);
  const own = publication({ branch: "topic", pullRequest: null });
  assert.equal(branchOf(none, own, none), "topic");
  assert.equal(branchOf(none, none, none), undefined);
});

test("only an active thread is the thread of a branch", () => {
  const state = { status: "ready", value: [thread()] } as const;
  assert.equal(threadOfBranch(state, "jo/london-1234")?.id, "thread-1");
  assert.equal(threadOfBranch(state, "main"), undefined);
  assert.equal(threadOfBranch(state, undefined), undefined);
});

test("a reader with member access has the panel while the list loads, and nobody has it without a repository or after a refusal", () => {
  const loading = { status: "loading" } as const;
  const error = (reason: ApiReason) =>
    ({
      status: "error",
      error: new ApiError({
        code: "permission-denied",
        reason,
        message: "Refused",
        requestId: "request",
        status: 403,
      }),
    }) as const;
  const unlinked: Project = { ...building, defaultBranch: null };
  assert.equal(showsThreads(signedIn, building, loading), true);
  assert.equal(showsThreads(signedIn, building, error("unavailable")), true);
  assert.equal(
    showsThreads(signedIn, building, error("permission-denied")),
    false,
  );
  assert.equal(showsThreads(signedIn, unlinked, loading), false);
  assert.equal(showsThreads(undefined, building, loading), false);
  // Nothing but the list's own answer proves a reviewer of a public project.
  const open: Project = {
    ...reviewer,
    visibility: "public",
    canComment: false,
  };
  const ready = { status: "ready", value: [] } as const;
  assert.equal(
    showsThreads({ ...signedIn, workspaceIds: [] }, open, ready),
    true,
  );
});

test("Change branch leads with the thread's own branch, leaves out the default branch, and ends with the branches of other threads, which refuse the press", () => {
  const listed = (
    name: string,
    over: Partial<StartBranch> = {},
  ): StartBranch => ({
    name,
    default: false,
    committedAt: null,
    thread: null,
    ...over,
  });
  const own = { id: "thread-1", branch: "topic" };
  const other = { id: "thread-2", shortId: "b2c3d4e5", title: "Cards" };
  const branches = [
    listed("main", { default: true }),
    listed("taken", { thread: other }),
    listed("free"),
    listed("topic", { thread: { ...other, id: "thread-1" } }),
  ];
  assert.deepEqual(changeRows(own, branches, ""), [
    { name: "topic" },
    { name: "free" },
    { name: "taken", detail: "In Cards", disabled: true },
  ]);
  assert.deepEqual(changeRows(own, [listed("free")], "fr"), [{ name: "free" }]);
});

test("Create thread needs a title or a message, and files or a pause need a message that can go", () => {
  const none = { files: [], held: false };
  const file = { files: [{}], held: false } as unknown as typeof none;
  const refuses = (over: Partial<Parameters<typeof refusesCreate>[0]>) =>
    refusesCreate({
      title: "",
      message: "",
      files: none,
      withMessage: true,
      paused: false,
      ...over,
    });
  const cases: [string, Parameters<typeof refuses>[0], boolean][] = [
    ["blank", { title: " ", message: "\n" }, true],
    ["a title", { title: "Cards" }, false],
    ["a message", { message: "Do it" }, false],
    ["a file alone", { title: "Cards", files: file }, true],
    ["a file with a message", { message: "Do it", files: file }, false],
    [
      "an upload that runs",
      { message: "Do it", files: { ...file, held: true } },
      true,
    ],
    ["a pause and a message", { message: "Do it", paused: true }, true],
    ["a pause and a title", { title: "Cards", paused: true }, false],
    [
      "a notice over a kept message",
      { message: "Do it", withMessage: false },
      true,
    ],
    [
      "a notice and a title",
      { title: "Cards", files: file, withMessage: false },
      false,
    ],
  ];
  for (const [name, over, refused] of cases)
    assert.equal(refuses(over), refused, name);
});
