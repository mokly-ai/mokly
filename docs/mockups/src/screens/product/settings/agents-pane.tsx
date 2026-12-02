import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { ResponsiveMenu } from "../../../entries/design/responsive-menu.mockup";
import {
  connectedLogins,
  kindLabels,
  loginCopy,
} from "../../../fixtures/agent-logins";
import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Pending, Section, StateMessage } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";

import { memberHiddenPanes } from "./panes";
import { SettingsSurface } from "./surface";

/**
 * The Agents panes: a member's own logins for Claude and Codex in the You
 * section, and the workspace's logins in the Workspace section, which
 * members without a login of their own use. Both list the two agents, each
 * with the kind of its login and its menu, or Connect. Members and reviewers
 * read the workspace's logins with neither, because credential actions are
 * an owner's or an admin's.
 */

/** Who reads the pane: owners and admins act on its logins; others read them. */
export type LoginReader = "administrator" | "member";

/** The agents that a login connects, in the order the panes list them. */
const agents: readonly LoginAgent[] = ["Claude", "Codex"];

/** Each scope's pane, and the drawings of its Connect modal by agent. */
export const agentPanes = {
  personal: {
    id: "agents",
    connect: {
      Claude: "product/settings/agents/connect",
      Codex: "product/settings/agents/connect/chatgpt",
    },
  },
  workspace: {
    id: "workspace-agents",
    connect: {
      Claude: "product/settings/workspace-agents/connect",
      Codex: "product/settings/workspace-agents/connect",
    },
  },
} as const satisfies Record<
  LoginScope,
  { id: string; connect: Record<LoginAgent, string> }
>;

/** The width of Connect at a section row's size, in px. */
const connectWidth = 84;

/**
 * One agent's login: the agent over the kind of its login, with the menu
 * that replaces or removes it, or over Not connected, with Connect. A member
 * reads the same row with no control.
 */
function LoginRow({
  agent,
  kind,
  scope,
  reader,
}: {
  agent: LoginAgent;
  kind?: LoginKind;
  scope: LoginScope;
  reader: LoginReader;
}) {
  const instance = scope + "-login-" + agent.toLowerCase();
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{agent}</span>
          </div>
          <span className="fo-note-detail">
            {kind ? kindLabels[kind] : loginCopy.notConnected}
          </span>
        </div>
        {reader === "member" ? undefined : kind ? (
          <ResponsiveMenu
            moklyInstance={instance}
            accessibilityLabel={"Actions for " + agent}
            title={agent}
            entries={[
              { id: "replace", label: loginCopy.replace },
              { id: "remove", label: loginCopy.remove, danger: true },
            ]}
            open={false}
            hostedSheet
          />
        ) : (
          <Action
            instance={instance + "-connect"}
            label={loginCopy.connect}
            whole={loginCopy.title(agent)}
            size="sm"
            to={agentPanes[scope].connect[agent]}
          />
        )}
      </div>
    </div>
  );
}

/**
 * One agent's row while the logins are read: the agent is known, so it
 * stays text, and the kind of its login and its control wait.
 */
function WaitingRow({ agent }: { agent: LoginAgent }) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts fo-wait-lines">
          <div className="fo-note-head">
            <span className="fo-note-title">{agent}</span>
          </div>
          <TextBar className="fo-note-detail" width="8em" />
        </div>
        <ControlPlaceholder size="sm" width={connectWidth} />
      </div>
    </div>
  );
}

/** The pane's layout: the agents' logins under their section, and the note. */
function Logins({
  scope,
  rows,
}: {
  scope: LoginScope;
  rows: (agent: LoginAgent) => ReactNode;
}) {
  return (
    <div className="fo-stack">
      <Section title={loginCopy.section} description={loginCopy.intro[scope]}>
        {agents.map((agent) => rows(agent))}
      </Section>
      {scope === "personal" && <p className="fo-copy">{loginCopy.machine}</p>}
    </div>
  );
}

/** An Agents pane in one of its four states, with the modal it opened. */
export function AgentsPane({
  scope,
  state,
  viewport,
  screen,
  modal,
  reader = "administrator",
}: {
  scope: LoginScope;
  state: ScreenState;
  viewport: Viewport;
  screen?: string;
  modal?: ReactNode;
  /** Who reads the logins: only the workspace's have a member reader. */
  reader?: LoginReader;
}) {
  const pane = agentPanes[scope].id;
  const logins = state === "empty" ? {} : connectedLogins[scope];
  return (
    <SettingsSurface
      pane={pane}
      state={state}
      viewport={viewport}
      title="Agents"
      screen={screen}
      modal={modal}
      hidden={reader === "member" ? memberHiddenPanes : []}
    >
      {state === "error" ? (
        <StateMessage
          title={loginCopy.readFailed}
          error
          reference={failureReference}
          action={
            <Action
              label="Try again"
              to={"product/settings/" + pane}
              tone="primary"
              size="md"
              icon="retry"
            />
          }
        />
      ) : state === "loading" ? (
        <Pending label={loginCopy.loading} labelMode="screen-reader-only">
          <Logins
            scope={scope}
            rows={(agent) => <WaitingRow key={agent} agent={agent} />}
          />
        </Pending>
      ) : (
        <Logins
          scope={scope}
          rows={(agent) => {
            const kind: LoginKind | undefined = logins[agent];
            return (
              <LoginRow
                key={agent}
                agent={agent}
                scope={scope}
                reader={reader}
                {...(kind === undefined ? {} : { kind })}
              />
            );
          }}
        />
      )}
    </SettingsSurface>
  );
}
