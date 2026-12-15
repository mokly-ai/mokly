import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch } from "../../../fixtures/agent-session";

import { agentPath } from "./agent-tabs";
import { StageAccessRefused } from "./stage-access";
import { StandalonePage } from "./standalone-page";

/**
 * The drawings of an agent branch's live stage that the cloud's own stage
 * draws in place of the live screens. Each is one screen component that
 * renders in both viewports.
 */

/**
 * The session host refused the screen cookie of Cal's live agent branch,
 * which another press can still fix. The live screens cannot mount, so the
 * cloud's bar names the branch as Live above the stage's one card, as it
 * does for a publication whose host refused the reader.
 */
// status: "ahead" (agent sessions)
export function AgentLiveRefusedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={agentPath + "/live-refused"}
      subject={agentBranch.name}
      publicationMeta={{ state: "live", detail: agentCopy.states.live }}
      stage={<StageAccessRefused source="live" />}
    />
  );
}
