/**
 * One changed file's diff under its turn: a region named by the file's path,
 * with the path in its head over its body. The body shows the lines of the
 * diff, which the head counts, an added line on the signal tint and a removed
 * one on the danger tint, the head of each hunk after the first as a quiet
 * line, and a line longer than the panel ends in an ellipsis. In place of the
 * lines, the body shows the read's wait, a quiet line that says why the file
 * shows none, or a failed read, announced as an alert. The host gives every
 * word and control.
 */

import type { ReactNode } from "react";

import { AgentFailure } from "../agent-log/agent-log.js";
import { AgentHiddenText } from "../agent-shared/agent-shared.js";

/**
 * One line of a diff: added, removed, or the same, with its mark in front,
 * or the head of a hunk, such as "@@ -24,6 +24,7 @@ export function Footer()",
 * which gives the line numbers where the hunk starts, so two distant edits do
 * not read as one block. A hunk's head is no line of the file, so the head of
 * the diff does not count it.
 */
export interface AgentDiffLine {
  kind: "add" | "del" | "same" | "hunk";
  text: string;
}

/** The added and the removed lines that the head counts. */
export interface AgentDiffCounts {
  added: number;
  removed: number;
  /**
   * The counts in words, such as "1 added, 1 removed", which assistive
   * technology hears in place of the marks.
   */
  label: string;
}

/**
 * What the diff shows under its head:
 *
 * - `lines`: the lines of the diff, which the head counts.
 * - `waiting`: the read's wait: the host's content in the place of the
 *   counts, such as the read's name, and in the place of the lines, such as
 *   one placeholder line.
 * - `note`: one quiet line in place of the lines, such as why the file shows
 *   none, with no counts.
 * - `failure`: a failed read in place of the lines, announced as an alert,
 *   with the host's one way to try again and its details, with no counts.
 */
export type AgentDiffBody =
  | {
      readonly kind: "lines";
      readonly counts: AgentDiffCounts;
      readonly lines: readonly AgentDiffLine[];
    }
  | {
      readonly kind: "waiting";
      /** The host's content in the counts' place, such as the read's name. */
      readonly counts: ReactNode;
      /** The host's content in the frame of one line, such as a bar. */
      readonly line: ReactNode;
    }
  | { readonly kind: "note"; readonly text: string }
  | {
      readonly kind: "failure";
      readonly title: string;
      /** The host's control, such as Try again. */
      readonly action?: ReactNode;
      /** The host's details of the failure, such as the request reference. */
      readonly details?: ReactNode;
    };

/** The end of the head: the counts of the lines, or what waits there. */
function DiffCounts({ body }: { body: AgentDiffBody }) {
  if (body.kind === "waiting")
    return (
      <span className="mbk-agent-diff-counts mbk-reset">{body.counts}</span>
    );
  if (body.kind !== "lines") return null;
  return (
    <span className="mbk-agent-diff-counts mbk-reset">
      <span aria-hidden="true" className="mbk-agent-added mbk-reset">
        +{body.counts.added}
      </span>
      <span aria-hidden="true" className="mbk-agent-removed mbk-reset">
        −{body.counts.removed}
      </span>
      <AgentHiddenText>, {body.counts.label}</AgentHiddenText>
    </span>
  );
}

/** What the body shows under the head. */
function DiffBody({ body }: { body: AgentDiffBody }) {
  switch (body.kind) {
    case "lines":
      return (
        <pre className="mbk-agent-diff-lines mbk-reset">
          {body.lines.map((line, index) => (
            <code
              className="mbk-agent-diff-line mbk-reset"
              data-line={line.kind}
              key={index}
            >
              {line.text}
            </code>
          ))}
        </pre>
      );
    case "waiting":
      // A div holds the line, because the host's placeholder can be a block,
      // which no paragraph may hold.
      return (
        <div className="mbk-agent-diff-lines mbk-reset">
          <div className="mbk-agent-diff-line mbk-reset">{body.line}</div>
        </div>
      );
    case "note":
      return <p className="mbk-agent-diff-note mbk-reset">{body.text}</p>;
    case "failure":
      return (
        <AgentFailure
          action={body.action}
          details={body.details}
          title={body.title}
        />
      );
  }
}

export function AgentDiff({
  body,
  path,
}: {
  /** What the diff shows under its head. */
  body: AgentDiffBody;
  /** The file's path in the repository, which names the region. */
  path: string;
}) {
  return (
    <section aria-label={path} className="mbk-agent-diff mbk-reset">
      <div className="mbk-agent-diff-head mbk-reset">
        <code className="mbk-agent-diff-path mbk-reset">{path}</code>
        <DiffCounts body={body} />
      </div>
      <DiffBody body={body} />
    </section>
  );
}
