import { agentCopy } from "../../../fixtures/agent-copy";
import { AgentGlyph } from "../agent-icons";

/**
 * What the agents panel adds to the stage: the cover over the start branch's
 * screens while the branch's first sandbox starts. The stage's tag row says
 * neither Live nor Build failed (Cal, 2026-12-21, B).
 */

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
