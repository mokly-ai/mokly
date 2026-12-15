import type { Viewport } from "@mokly/mokly";

import { subagentTurn, untitledTurn } from "../../../fixtures/agent-subagent";
import type { SubagentTurnFacts } from "../../../fixtures/agent-subagent";

import { BranchPanel, newHead } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { SessionLog } from "./agent-panel";
import { RunningSubagentTurn, SubagentTurn } from "./agent-subagent";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of Cal's first turn as it ran with a subagent, beside the
 * canonical drawing: the finished turn whose work Cal opened, with the
 * subagent's thread folded under the step that started it, the same thread
 * open, a thread with no description, and the thread while it runs. The
 * turn pushed nothing, and the live screens hold its edits. Each is one
 * screen component that renders in both viewports.
 */

/** The folder of the subagent's drawings. */
const subagentPath = agentPath + "/subagent";

/**
 * Cal's branch after the turn: the turn's work open, with the subagent's
 * thread `threadOpen` or folded.
 */
function FinishedSubagent({
  viewport,
  screen,
  facts,
  threadOpen,
}: {
  viewport: Viewport;
  screen: string;
  facts: SubagentTurnFacts;
  threadOpen: boolean;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <BranchPanel viewport={viewport} head={newHead(screen, false)}>
          <SessionLog>
            <SubagentTurn facts={facts} threadOpen={threadOpen} />
          </SessionLog>
        </BranchPanel>
      }
    />
  );
}

/** The finished turn's work, with the subagent's thread folded. */
export function AgentSubagentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FinishedSubagent
      viewport={viewport}
      screen={subagentPath}
      facts={subagentTurn}
      threadOpen={false}
    />
  );
}

/** The subagent's thread that Cal opened: its steps, then its reply. */
export function AgentSubagentOpenScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FinishedSubagent
      viewport={viewport}
      screen={subagentPath + "/open"}
      facts={subagentTurn}
      threadOpen
    />
  );
}

/** A subagent that the runner gave no description, folded. */
export function AgentSubagentUntitledScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FinishedSubagent
      viewport={viewport}
      screen={subagentPath + "/untitled"}
      facts={untitledTurn}
      threadOpen={false}
    />
  );
}

/**
 * The turn runs while its subagent runs: the thread is open, with its steps
 * so far, and Stop stands beside Send.
 */
export function AgentSubagentRunningScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = subagentPath + "/running";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <BranchPanel
          viewport={viewport}
          head={newHead(screen, true)}
          under={{ kind: "composer", composer: { working: true } }}
        >
          <SessionLog>
            <RunningSubagentTurn />
          </SessionLog>
        </BranchPanel>
      }
    />
  );
}
