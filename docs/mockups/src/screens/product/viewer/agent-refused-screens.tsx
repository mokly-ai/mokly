import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of a turn that skipped a refused login: the starter's own
 * login, and the workspace's. Only the session's starter reads the line,
 * because the composer under it is the starter's alone. Each is one screen
 * component that renders in both viewports.
 */

/** The drawing of a skipped personal login, whose variant skips the workspace's. */
const refusedPath = agentPath + "/refused";

/**
 * Cal's turn skipped his refused subscription and ran on the workspace's API
 * key, which draws no credit line: the line over the composer names his
 * login, with Replace.
 */
export function AgentRefusedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={refusedPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={refusedPath}
          under={{ kind: "composer", skipped: "personal" }}
        />
      }
    />
  );
}

/**
 * Alex, an admin with no login of his own, after his turn in his own
 * session, which skipped the workspace's refused API key and ran on Mokly
 * credits: the line names the workspace's login, with no Replace, because
 * owners and admins replace it in the workspace's Agents pane, and the
 * credit line stands under it, nearest the composer.
 */
export function AgentRefusedWorkspaceScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = refusedPath + "/workspace";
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
          under={{
            kind: "composer",
            skipped: "workspace",
            credits: "inUse",
          }}
        />
      }
    />
  );
}

/** The drawing of agent messages that the operator paused. */
const pausedPath = agentPath + "/messages-paused";

/**
 * Cal's own session while the operator pauses agent messages: the line over
 * the composer says so, with no action, and Send is off whatever the field
 * holds. The field keeps his draft for when messages open again.
 */
export function AgentMessagesPausedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={pausedPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={pausedPath}
          under={{
            kind: "composer",
            paused: true,
            composer: { held: true },
          }}
        />
      }
    />
  );
}
