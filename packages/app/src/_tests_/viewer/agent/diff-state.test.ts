import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, transportError } from "../../../api/errors";
import type { ApiCode } from "../../../api/errors";
import type { AgentFileDiff } from "../../../data/agent-sessions";
import { diffAnswer, diffFailure } from "../../../viewer/agent/diff-state";

/*
 * What the diff of a pressed chip shows from its read: the lines of a text
 * file's patch with their marks, which its head counts, each hunk after the
 * first led by its header; one quiet line for a binary file, a text file
 * with no changed line, each of the runner's three failures and a paused or
 * ended sandbox; and a failed read, with Try again where the same read can
 * pass.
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

// Catches the patch's head, the first hunk's head or the note of a missing
// last line feed drawn as a line of the file, a later hunk that runs on from
// the one before with no head of its own, a removed line taken for the
// patch's head, and counts that are not those of the lines shown.
test("a text file's diff shows each line of its hunks with its mark, leads each hunk after the first with its head, and counts the lines that it shows", () => {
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
      { kind: "hunk", text: "@@ -40,2 +40,2 @@ Home" },
      { kind: "del", text: "----" },
      { kind: "add", text: "+***" },
    ],
    added: 2,
    removed: 2,
  });
  // A patch that only adds, or only removes, shows its lines.
  assert.deepEqual(diffAnswer(diff("@@ -1 +1,2 @@\n # Home\n+Next\n")), {
    kind: "lines",
    lines: [
      { kind: "same", text: " # Home" },
      { kind: "add", text: "+Next" },
    ],
    added: 1,
    removed: 0,
  });
  assert.deepEqual(diffAnswer(diff("@@ -1,2 +1 @@\n # Home\n-Next\n")), {
    kind: "lines",
    lines: [
      { kind: "same", text: " # Home" },
      { kind: "del", text: "-Next" },
    ],
    added: 0,
    removed: 1,
  });
});

// Catches a binary file drawn as its patch, a text file with no changed line
// drawn as "+0 −0" over an empty body, and a failure of the runner drawn as
// a failed read.
test("a binary file, a text file with no changed line and each of the runner's three failures show one quiet line", () => {
  const answers: AgentFileDiff[] = [
    diff("Binary files a/public/hero.png and b/public/hero.png differ\n", true),
    // A mode change and an empty new file: a patch with no hunk.
    diff(
      [
        "diff --git a/scripts/check.sh b/scripts/check.sh",
        "old mode 100644",
        "new mode 100755",
        "",
      ].join("\n"),
    ),
    diff(
      [
        "diff --git a/public/.nojekyll b/public/.nojekyll",
        "new file mode 100644",
        "index 0000000..e69de29",
        "",
      ].join("\n"),
    ),
    { result: "file-not-found" },
    { result: "file-unavailable" },
    { result: "file-too-large" },
  ];
  assert.deepEqual(answers.map(diffAnswer), [
    { kind: "note", note: "binary" },
    { kind: "note", note: "no-lines" },
    { kind: "note", note: "no-lines" },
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
