import type { AgentDiffLine } from "@mokly/ui/agent-files";

import type { ApiError } from "../../api/errors";
import type { ApiReason } from "../../api/reasons";
import type { AgentFileDiff } from "../../data/agent-sessions";

/**
 * What the diff of a pressed chip shows from its read, as
 * `viewer-chrome-agent.md` gives it: the lines of the file's patch, which
 * its head counts, one quiet line where the read gives none, or a failed
 * read with Try again where the same read can pass.
 */

/**
 * Why a diff shows one quiet line in place of its lines: a binary file, a
 * text file with no changed line, such as a mode change or an empty new
 * file, each of the runner's three failures, and a paused or ended sandbox.
 */
export type DiffNote =
  | "binary"
  | "no-lines"
  | "file-not-found"
  | "file-unavailable"
  | "file-too-large"
  | "agent-sandbox-paused"
  | "agent-sandbox-lost";

/** What the diff of a pressed chip shows under its head. */
export type DiffShown =
  | { kind: "reading" }
  | {
      kind: "lines";
      lines: readonly AgentDiffLine[];
      added: number;
      removed: number;
    }
  | { kind: "note"; note: DiffNote }
  | { kind: "failed"; error: ApiError; retry: boolean };

/** The kind of one line of a hunk, from its mark. */
function lineKind(text: string): AgentDiffLine["kind"] {
  if (text.startsWith("+")) return "add";
  if (text.startsWith("-")) return "del";
  return "same";
}

/**
 * The lines of a file's patch that the diff shows, each with its mark: the
 * lines of its hunks, each hunk after the first led by its head, without the
 * patch's own head, the first hunk's head or the note that the file ends
 * without a line feed. A hunk's head is no line of the file, so the counts
 * leave it out.
 */
function patchLines(patch: string): Extract<DiffShown, { kind: "lines" }> {
  const lines: AgentDiffLine[] = [];
  let inHunk = false;
  for (const text of patch.split("\n")) {
    if (text.startsWith("@@")) {
      if (inHunk) lines.push({ kind: "hunk", text });
      inHunk = true;
    } else if (inHunk && !text.startsWith("\\"))
      lines.push({ kind: lineKind(text), text });
  }
  // The patch ends with a line feed, after which no line follows.
  if (lines.at(-1)?.text === "") lines.pop();
  return {
    kind: "lines",
    lines,
    added: lines.filter((line) => line.kind === "add").length,
    removed: lines.filter((line) => line.kind === "del").length,
  };
}

/**
 * What a text file's patch shows: its lines, or, where it adds and removes
 * no line, such as a mode change or an empty new file, the quiet line that
 * says so in place of "+0 −0" over an empty body.
 */
function textDiff(patch: string): DiffShown {
  const shown = patchLines(patch);
  return shown.added === 0 && shown.removed === 0
    ? { kind: "note", note: "no-lines" }
    : shown;
}

/** What one answer of the diff read shows. */
export function diffAnswer(answer: AgentFileDiff): DiffShown {
  switch (answer.result) {
    case "diff":
      return answer.binary
        ? { kind: "note", note: "binary" }
        : textDiff(answer.patch);
    case "file-not-found":
    case "file-unavailable":
    case "file-too-large":
      return { kind: "note", note: answer.result };
  }
}

/** The refusals of the diff read that the same read meets again. */
const settled: ReadonlySet<ApiReason> = new Set([
  "not-found",
  "validation-failed",
]);

/**
 * What a refused or failed diff read shows. A paused or ended sandbox is a
 * known state, which a quiet line says. Every other failure offers Try
 * again, unless the same read meets the same refusal.
 */
export function diffFailure(error: ApiError): DiffShown {
  if (
    error.reason === "agent-sandbox-paused" ||
    error.reason === "agent-sandbox-lost"
  )
    return { kind: "note", note: error.reason };
  return {
    kind: "failed",
    error,
    retry: error.reason === "unrecognized" || !settled.has(error.reason),
  };
}
