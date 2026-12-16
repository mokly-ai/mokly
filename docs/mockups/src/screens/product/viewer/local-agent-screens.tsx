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
 * and a draft while `claude` is signed out or missing.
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
 * A notice about `claude` in the place of the composer and of the start
 * place picker, with the words of its state and Try again, which asks the
 * host about `claude` again.
 */
function ClaudeNoticePage({
  viewport,
  name,
  title,
  detail,
}: {
  viewport: Viewport;
  name: string;
  title: string;
  detail: string;
}) {
  const screen = localAgentPath + "/" + name;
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
                title={title}
                detail={detail}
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

/** `claude` is signed out: the command that signs it in. */
export function LocalAgentSignedOutScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ClaudeNoticePage
      viewport={viewport}
      name="claude-signed-out"
      title={localCopy.agent.signedOut}
      detail={localCopy.agent.signedOutDetail}
    />
  );
}

/** The host finds no `claude`: install or update Claude Code. */
export function LocalAgentMissingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ClaudeNoticePage
      viewport={viewport}
      name="claude-missing"
      title={localCopy.agent.missing}
      detail={localCopy.agent.missingDetail}
    />
  );
}
