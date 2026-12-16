import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { FailedPanel } from "./agent-session-panels";
import { agentPath } from "./agent-tabs";
import { FailedTurn } from "./agent-turns";
import { NoLoginPanel } from "./agent-wait-panels";

/**
 * The drawings of a Codex session where the Agent tab's words or actions
 * differ from a Claude session's: the composer's field and the face of its
 * model menu, GPT-6.2 Sol High, a failed turn, the
 * line of a skipped login, the starter's own and the workspace's, and the
 * no-login notice, which offers Connect Codex alone, because Mokly credits
 * serve Claude alone. Every other drawing of the tab is the same for both
 * agents but the name, so the Claude drawings draw it. Each is one screen
 * component that renders in both viewports.
 */

/** The folder of the Codex drawings beside the agents panel's canonical one. */
export const codexPath = agentPath + "/codex";

/**
 * Cal's session on Codex after a turn that changed two files and pushed one
 * commit: the log names Codex, and the composer's field says Message Codex.
 */
// status: "ahead" (agent sessions, Codex)
export function AgentCodexScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={codexPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel viewport={viewport} screen={codexPath} agent="Codex" />
      }
    />
  );
}

/** The first Codex turn failed after its reads. */
export function AgentCodexFailedScreen({ viewport }: { viewport: Viewport }) {
  const screen = codexPath + "/failed";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={<FailedPanel viewport={viewport} screen={screen} agent="Codex" />}
    />
  );
}

/**
 * Cal's Codex turn skipped his refused Codex API key and ran on the
 * workspace's Codex endpoint: the line over the composer names his Codex
 * login, with Replace, which opens his pane on that login.
 */
export function AgentCodexRefusedScreen({ viewport }: { viewport: Viewport }) {
  const screen = codexPath + "/refused";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          agent="Codex"
          under={{ kind: "composer", skipped: "personal" }}
        />
      }
    />
  );
}

/**
 * Alex, an admin with no Codex login of his own, in his own Codex session:
 * the provider refused the workspace's Codex endpoint, so his last turn
 * failed, and the line over the composer names the workspace's Codex login,
 * with no Replace. Mokly credits do not serve Codex, so no turn skipped the
 * login, and no credit line shows.
 */
export function AgentCodexWorkspaceScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = codexPath + "/workspace";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      account={namedReader(members[1])}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          shown="dark"
          agent="Codex"
          after={<FailedTurn />}
          under={{ kind: "composer", skipped: "workspace" }}
        />
      }
    />
  );
}

/**
 * No Codex login can run Cal's next message: he has no Codex login of his
 * own, and the workspace has none. The notice takes the composer's place,
 * with Connect Codex alone, and no line of Mokly credits.
 */
export function AgentCodexNoLoginScreen({ viewport }: { viewport: Viewport }) {
  const screen = codexPath + "/no-login";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<NoLoginPanel viewport={viewport} screen={screen} agent="Codex" />}
    />
  );
}
