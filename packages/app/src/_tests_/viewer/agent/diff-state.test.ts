import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, transportError } from "../../../api/errors";
import type { ApiCode } from "../../../api/errors";
import type { AgentFileDiff } from "../../../data/agent-sessions";
import { diffAnswer, diffFailure } from "../../../viewer/agent/diff-state";

/*
 * What the diff of a pressed chip shows from its read: the lines of a text
 * file's patch with their marks, which its head counts; one quiet line for a
 * binary file, each of the runner's three failures and a paused or ended
 * sandbox; and a failed read, with Try again where the same read can pass.
 */

function diff(patch: string, binary = false): AgentFileDiff {
  return {
    result: "diff",
    path: "src/screens/home.tsx",
    baseBranch: "main",
    patch,
    binary,
  };
}

function refusal(code: ApiCode, reason: string, status: number): ApiError {
  return new ApiError({
    code,
    reason,
    message: reason,
    requestId: "ref-" + reason,
    status,
  });
}

// Catches the patch's head, a hunk's head or the note of a missing last line
// feed drawn as a line of the file, a removed line taken for the patch's
// head, and counts that are not those of the lines shown.
test("a text file's diff shows each line of its hunks with its mark, and counts the lines that it shows", () => {
  const patch = [
    "diff --git a/docs/home.md b/docs/home.md",
    "index 3b18e51..a9c2b7d 100644",
    "--- a/docs/home.md",
    "+++ b/docs/home.md",
    "@@ -12,4 +12,4 @@ Home",
    " # Home",
    "-Get started is secondary.",
    "+Get started is primary.",
    " ",
    "@@ -40,2 +40,2 @@ Home",
    "----",
    "+***",
    "\\ No newline at end of file",
    "",
  ].join("\n");
  assert.deepEqual(diffAnswer(diff(patch)), {
    kind: "lines",
    lines: [
      { kind: "same", text: " # Home" },
      { kind: "del", text: "-Get started is secondary." },
      { kind: "add", text: "+Get started is primary." },
      { kind: "same", text: " " },
      { kind: "del", text: "----" },
      { kind: "add", text: "+***" },
    ],
    added: 2,
    removed: 2,
  });
});

// Catches a binary file drawn as its patch, and a failure of the runner
// drawn as a failed read.
test("a binary file and each of the runner's three failures show one quiet line", () => {
  const answers: AgentFileDiff[] = [
    diff("Binary files a/public/hero.png and b/public/hero.png differ\n", true),
    { result: "file-not-found" },
    { result: "file-unavailable" },
    { result: "file-too-large" },
  ];
  assert.deepEqual(answers.map(diffAnswer), [
    { kind: "note", note: "binary" },
    { kind: "note", note: "file-not-found" },
    { kind: "note", note: "file-unavailable" },
    { kind: "note", note: "file-too-large" },
  ]);
});

// Catches a paused or ended sandbox drawn as a failed read, and Try again
// offered where the same read meets the same refusal, or missing where a
// retry can pass.
test("a paused or ended sandbox shows its quiet line, and a failed read offers Try again only where the same read can pass", () => {
  for (const reason of ["agent-sandbox-paused", "agent-sandbox-lost"] as const)
    assert.deepEqual(
      diffFailure(refusal("failed-precondition", reason, 400)),
      { kind: "note", note: reason },
      reason,
    );
  const cases: [ApiError, boolean][] = [
    [refusal("unavailable", "agent-runner-unavailable", 503), true],
    [transportError("ref-offline"), true],
    [refusal("internal", "internal-error", 500), true],
    [refusal("not-found", "not-found", 404), false],
    [refusal("invalid-argument", "validation-failed", 400), false],
  ];
  for (const [error, retry] of cases)
    assert.deepEqual(
      diffFailure(error),
      { kind: "failed", error, retry },
      error.rawReason,
    );
});
