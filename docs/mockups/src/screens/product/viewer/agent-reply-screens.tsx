import type { Viewport } from "@mokly/mokly";
import { AgentPrompt, AgentReply } from "@mokly/ui/agent-log";

import { markdownTurn } from "../../../fixtures/agent-markdown-turn";
import { agentName } from "../../../fixtures/agent-session";

import { FinishedPanel } from "./agent-branch-panel";
import { TurnFoot } from "./agent-files";
import { AgentPage } from "./agent-page";
import { agentPath } from "./agent-tabs";

/**
 * The canonical branch after Cal's question, which Claude answered in
 * Markdown: its heading, strong lead, points, steps, table and code block
 * draw as marks, not as their text. The answer made no tool call and changed
 * no file, so its turn shows no work and its foot only its time.
 */
export function AgentReplyScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/reply";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          after={
            <>
              <AgentPrompt who="You">{markdownTurn.prompt}</AgentPrompt>
              <AgentReply who={agentName} blocks={markdownTurn.reply} />
              <TurnFoot time={markdownTurn.time} files={[]} />
            </>
          }
        />
      }
    />
  );
}
