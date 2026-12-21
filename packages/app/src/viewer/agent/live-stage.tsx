import { AgentIcon } from "../../components/agent-icons";
import { agentStageShows } from "../agent-stage";
import type { ViewerEntry } from "../entry";
import type { ViewerSlots } from "../host";

import { agentCopy } from "./copy";

/**
 * The start branch's screens dimmed under the note that names them, until
 * the live screens start. It covers the preview, and the pointer passes
 * through it to the screens.
 */
function StartCover({ from }: { from: string }) {
  return (
    <div className="fo-agent-stage-cover">
      <p className="fo-agent-stage-note" role="status">
        <AgentIcon name="running" size={14} />
        {agentCopy.stageNote(from)}
      </p>
    </div>
  );
}

/**
 * What an agent branch's stage adds to the viewer: the cover over the start
 * branch's screens while the sandbox starts. The stage's tag row says neither
 * Live nor Build failed, because the pill and the stage already show what the
 * reader sees. Every other address adds nothing.
 */
export function liveStageSlots(entry: ViewerEntry): Pick<ViewerSlots, "cover"> {
  if (entry.kind !== "agent-branch") return {};
  const { dimmedFrom } = agentStageShows(entry);
  return dimmedFrom === undefined
    ? {}
    : { cover: <StartCover from={dimmedFrom} /> };
}
