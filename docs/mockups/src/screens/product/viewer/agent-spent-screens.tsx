import type { Viewport } from "@mokly/mokly";

import { creditCopy } from "../../../fixtures/agent-usage";
import { members } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import { namedReader } from "./account-trigger";
import { NoLoginBlock, SpentBlock } from "./agent-notices";
import { AgentPage } from "./agent-page";
import { DraftTabPanel, StoppedPanel } from "./agent-session-panels";
import { agentPath } from "./agent-tabs";
import { SpentPanel } from "./agent-wait-panels";

/**
 * The drawings of Cal's Team workspace while it gets no new sandbox time,
 * because its session minutes are spent and no overage room is left: the
 * Team spent notice in the Agent tab, for an owner and for a member who is
 * not an owner, and in a draft tab of the row's +. Beside them, the turns
 * that Mokly stopped when the session minutes ran out and when the Mokly
 * credits ran out. The New branch dialog on a spent pool is drawn in
 * `agent-new-branch.tsx`. Each is one screen component that renders in both
 * viewports.
 */

/** The drawing of the Team spent notice, beside the Free one. */
const teamSpentPath = agentPath + "/credits/team-spent";

/**
 * Cal's Team workspace used its session minutes with no overage room left:
 * the sandbox pauses, so the pill says Paused and the stage shows the
 * branch's newest publication, and the notice says that sessions resume
 * when the billing period renews. Cal, an owner, gets Open billing.
 */
export function AgentTeamSpentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={teamSpentPath}
      stage="paused"
      edited
      panel={
        <SpentPanel viewport={viewport} screen={teamSpentPath} plan="team" />
      }
    />
  );
}

/**
 * The same notice for Alex, an admin who started the session and is not an
 * owner: no Open billing, and the sentence that asks an owner to raise the
 * overage limit.
 */
export function AgentTeamSpentReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = teamSpentPath + "/reader";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      account={namedReader(members[1])}
      stage="paused"
      edited
      panel={
        <SpentPanel
          viewport={viewport}
          screen={screen}
          plan="team"
          owner={false}
        />
      }
    />
  );
}

/**
 * A draft tab from the row's + while the workspace gets no new sandbox
 * time: the spent notice takes the composer's place before any send.
 */
export function AgentDraftSpentScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/draft/spent";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage="paused"
      edited
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={screen}
          next={{ footer: <SpentBlock plan="team" /> }}
        />
      }
    />
  );
}

/**
 * Mokly stopped the first turn when the session minutes ran out. The
 * sandbox stays paused, so the pill says Paused and the stage shows the
 * start branch's publication, because the branch has none yet. The spent
 * notice takes the composer's place.
 */
export function AgentStoppedMinutesScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = agentPath + "/stopped/minutes";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage="paused"
      pausedSha={publication.sha}
      panel={
        <StoppedPanel
          viewport={viewport}
          screen={screen}
          by="minutes"
          footer={<SpentBlock plan="team" />}
        />
      }
    />
  );
}

/**
 * Mokly stopped the first turn when the Mokly credits ran out, at the
 * workspace's overage limit. The sandbox stays live, and the composer's
 * place holds the notice that the next turn gets: neither Cal nor the
 * workspace has a login, so Connect Claude, and Cal's Open billing.
 */
export function AgentStoppedCreditsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = agentPath + "/stopped/credits";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      panel={
        <StoppedPanel
          viewport={viewport}
          screen={screen}
          by="credits"
          footer={<NoLoginBlock detail={creditCopy.limit} billing />}
        />
      }
    />
  );
}
