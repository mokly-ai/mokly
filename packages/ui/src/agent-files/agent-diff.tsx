/**
 * One changed file's diff under its turn: a region named by the file's path,
 * with the path and the counts in its head over the lines of the diff. An
 * added line stands on the signal tint and a removed one on the danger tint,
 * and a line longer than the panel ends in an ellipsis.
 */

import { AgentHiddenText } from "../agent-shared/agent-shared.js";

/** One line of a diff: added, removed, or the same, with its mark in front. */
export interface AgentDiffLine {
  kind: "add" | "del" | "same";
  text: string;
}

export function AgentDiff({
  added,
  counts,
  lines,
  path,
  removed,
}: {
  added: number;
  /**
   * The counts in words, such as "1 added, 1 removed", which assistive
   * technology hears in place of the marks.
   */
  counts: string;
  lines: readonly AgentDiffLine[];
  /** The file's path in the repository, which names the region. */
  path: string;
  removed: number;
}) {
  return (
    <section aria-label={path} className="mbk-agent-diff mbk-reset">
      <div className="mbk-agent-diff-head mbk-reset">
        <code className="mbk-agent-diff-path mbk-reset">{path}</code>
        <span className="mbk-agent-diff-counts mbk-reset">
          <span aria-hidden="true" className="mbk-agent-added mbk-reset">
            +{added}
          </span>
          <span aria-hidden="true" className="mbk-agent-removed mbk-reset">
            −{removed}
          </span>
          <AgentHiddenText>, {counts}</AgentHiddenText>
        </span>
      </div>
      <pre className="mbk-agent-diff-lines mbk-reset">
        {lines.map((line, index) => (
          <code
            className="mbk-agent-diff-line mbk-reset"
            data-line={line.kind}
            key={index}
          >
            {line.text}
          </code>
        ))}
      </pre>
    </section>
  );
}
