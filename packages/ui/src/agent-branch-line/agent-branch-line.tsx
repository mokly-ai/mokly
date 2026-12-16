/**
 * The branch line under the session tab row: the host's glyph, its word
 * before the start branch, such as "From", and the start branch in code
 * type, which never shortens and wraps where it must, so a reader who cannot
 * hover reads the whole name. At the line's end stand the commits and the
 * host's end control, such as Open pull request, its busy form, or the link
 * to the pull request: on the name's row while the name leaves room for
 * them, else on their own row under it. Their part keeps one height and one
 * least width whatever the end control is, so only the name decides the
 * rows, and no change of the end control moves the log under the line. A
 * refusal of the end control's write stands around the whole line in the
 * host's own failure frame, so the line takes none.
 */

import type { ReactNode } from "react";

import { AgentGlyph } from "../agent-shared/agent-shared.js";

export function AgentBranchLine({
  branch,
  commits,
  end,
  from,
  glyph,
}: {
  /** The start branch's name. */
  branch: string;
  /** The commits in words, such as "1 commit". */
  commits: string;
  /**
   * The host's control at the line's end. A control taller than the row,
   * such as a link with a 44px touch target, keeps its middle on the row's
   * middle, and its touch area reaches outside the row.
   */
  end?: ReactNode;
  /** The word before the start branch, such as "From". */
  from: string;
  /** The host's branch glyph, which assistive technology skips. */
  glyph: ReactNode;
}) {
  return (
    <div className="mbk-agent-branch mbk-reset">
      <span className="mbk-agent-branch-from mbk-reset">
        <AgentGlyph>{glyph}</AgentGlyph>
        <span className="mbk-agent-branch-name mbk-reset">
          {from}{" "}
          <code className="mbk-agent-branch-code mbk-reset">{branch}</code>
        </span>
      </span>
      <span className="mbk-agent-branch-end mbk-reset">
        <span className="mbk-reset">{commits}</span>
        {end}
      </span>
    </div>
  );
}
