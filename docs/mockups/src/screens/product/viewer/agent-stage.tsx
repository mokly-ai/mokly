import { agentCopy } from "../../../fixtures/agent-copy";
import { AgentGlyph } from "../agent-icons";

/**
 * What the agents panel adds to the stage: Live in the stage's tag row while
 * the stage shows an agent branch's live screens, Build failed in its place
 * while serve's newest rebuild failed, and the cover over the start branch's
 * screens while the branch's first sandbox starts.
 */

/** Live after the change status, with its dot in the signal colour. */
export function LiveTag() {
  return (
    <span className="fo-agent-live">
      <span className="fo-agent-live-dot" aria-hidden="true" />
      {agentCopy.states.live}
    </span>
  );
}

/**
 * Build failed after the change status, in place of Live, while serve's
 * newest rebuild failed and none waits or runs: the frame of Live in the
 * danger tone, with no glyph, as the change status has none. The tag is
 * words alone, with no control, no tooltip and none of serve's errors,
 * because the reader asks Claude, who reads them.
 */
export function BuildFailedTag() {
  return <span className="fo-agent-build-failed">{agentCopy.buildFailed}</span>;
}

/**
 * The start branch's screens dimmed under the note that names them, until
 * the live screens start. It covers the preview pane, under the right panel
 * and the dock, as the comparison message does.
 */
export function StartCover({ from }: { from: string }) {
  return (
    <div className="fo-agent-stage-cover">
      <p className="fo-agent-stage-note" role="status">
        <AgentGlyph name="running" size={14} />
        {agentCopy.stageNote(from)}
      </p>
    </div>
  );
}
