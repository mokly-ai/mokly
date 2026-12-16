import type { Viewport } from "@mokly/mokly";
import { AgentNotice } from "@mokly/ui/agent-notices";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { agentCopy } from "../../../fixtures/agent-copy";
import { alexTurn, turn } from "../../../fixtures/agent-session";
import { localCopy, shownCheckout } from "../../../fixtures/local-mode";
import { AgentGlyph } from "../agent-icons";
import { iconSize } from "../icons";
import { Action } from "../page-parts";

import { SessionLog } from "./agent-panel";
import { SessionComposer } from "./agent-session-composer";
import { RunningTurn } from "./agent-turns";
import {
  LocalAgentPanel,
  LocalTabs,
  LoginLine,
  localAgentPath,
  localStartPath,
} from "./local-agent-panel";
import type { LocalSessionTab, LoginKind } from "./local-agent-panel";
import { LocalViewerPage } from "./local-viewer";

// status: "ahead" (local mode, agent sessions, Claude)

/**
 * The local Agent tab over a checkout's live screens: Cal's session while
 * its turn runs, with the line of his Claude subscription or of an API key,
 * and a draft while `claude` is signed out.
 */

/** The checkout's two sessions, each titled by its first message. */
export const localSessions: readonly LocalSessionTab[] = [
  { id: "hero", title: turn.prompt, running: true, to: localAgentPath },
  { id: "dark", title: alexTurn.prompt, to: localAgentPath },
];

/** A draft tab after the checkout's sessions, from the row's +. */
export const draftTabs: readonly LocalSessionTab[] = [
  ...localSessions.map((tab) => ({ ...tab, running: false })),
  { id: "draft", to: localStartPath },
];

/** Cal's session while its turn runs, under the line of the login's kind. */
function WorkingPage({
  viewport,
  screen,
  login,
}: {
  viewport: Viewport;
  screen: string;
  login: LoginKind;
}) {
  return (
    <LocalViewerPage
      viewport={viewport}
      screen={screen}
      agent={{
        edited: true,
        panel: (
          <LocalAgentPanel
            viewport={viewport}
            head={
              <LocalTabs tabs={localSessions} current={0} screen={screen} />
            }
            foot={
              <>
                <LoginLine kind={login} />
                <SessionComposer working />
              </>
            }
          >
            <SessionLog>
              <RunningTurn />
            </SessionLog>
          </LocalAgentPanel>
        ),
      }}
    />
  );
}

/** The turn runs, on Cal's Claude subscription. */
export function LocalAgentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <WorkingPage
      viewport={viewport}
      screen={localAgentPath}
      login="subscription"
    />
  );
}

/** The turn runs on an API key in Cal's environment. */
export function LocalAgentApiKeyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <WorkingPage
      viewport={viewport}
      screen={localAgentPath + "/api-key"}
      login="api-key"
    />
  );
}

/** A draft's empty session. */
export function LocalDraftState({ detail }: { detail: string }) {
  return (
    <AgentTabState
      glyph={<AgentGlyph name="agent" size={iconSize.state} />}
      title={agentCopy.draft.title}
      detail={detail}
    />
  );
}

/**
 * `claude` is signed out: the notice takes the place of the composer and of
 * the start place picker, with the command that signs it in and Try again,
 * which asks `claude` for its login again.
 */
export function LocalAgentSignedOutScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = localAgentPath + "/claude-signed-out";
  return (
    <LocalViewerPage
      viewport={viewport}
      screen={screen}
      agent={{
        panel: (
          <LocalAgentPanel
            viewport={viewport}
            expanded
            head={<LocalTabs tabs={draftTabs} current={2} screen={screen} />}
            foot={
              <AgentNotice
                title={localCopy.agent.signedOut}
                detail={localCopy.agent.signedOutDetail}
                actions={
                  <Action
                    instance="local-claude-retry"
                    label={localCopy.agent.retry}
                    to={localStartPath}
                    tone="primary"
                    size="sm"
                  />
                }
              />
            }
          >
            <LocalDraftState
              detail={localCopy.start.draft.local(shownCheckout.branch)}
            />
          </LocalAgentPanel>
        ),
      }}
    />
  );
}
