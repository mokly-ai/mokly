import { AgentIcon } from "../../components/agent-icons";
import { agentStageShows } from "../agent-stage";
import type { ViewerEntry } from "../entry";
import type { ViewerSlots } from "../host";

import { agentCopy } from "./copy";

/** Live after the entry's change status, with its dot in the signal colour. */
function LiveTag() {
  return (
    <span className="fo-agent-live">
      <span className="fo-agent-live-dot" aria-hidden="true" />
      {agentCopy.live}
    </span>
  );
}

/**
 * Build failed after the entry's change status, in place of Live, while
 * serve's newest rebuild failed and none waits or runs: the words alone, in
 * the frame of Live in the danger tone.
 */
function BuildFailedTag() {
  return <span className="fo-agent-build-failed">{agentCopy.buildFailed}</span>;
}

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
 * What an agent branch's stage adds to the viewer, from the decision that
 * chose the stage: Live after the entry's change status while the shown
 * screens follow the sandbox, or Build failed in its place while
 * `buildFailed` says that serve's newest rebuild failed, and the cover over
 * the start branch's screens while the sandbox starts. A view sandbox adds
 * Live while it shows its live screens. Every other address adds neither.
 */
export function liveStageSlots(
  entry: ViewerEntry,
  buildFailed: boolean,
): Pick<ViewerSlots, "tag" | "cover"> {
  if (entry.kind === "view-sandbox") {
    const { sandbox } = entry;
    const link = sandbox.kind === "live" ? sandbox.sandbox.sandbox.link : null;
    const live = link?.online === true && link.serve === "ready";
    return live ? { tag: buildFailed ? <BuildFailedTag /> : <LiveTag /> } : {};
  }
  if (entry.kind !== "agent-branch") return {};
  const { live, dimmedFrom } = agentStageShows(entry);
  return {
    ...(live ? { tag: buildFailed ? <BuildFailedTag /> : <LiveTag /> } : {}),
    ...(dimmedFrom === undefined
      ? {}
      : { cover: <StartCover from={dimmedFrom} /> }),
  };
}
