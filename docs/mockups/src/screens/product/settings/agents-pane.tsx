import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { connectedLogins, loginCopy } from "../../../fixtures/agent-logins";
import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Pending, Section, StateMessage } from "../page-parts";

import { LoginRow, WaitingRow } from "./agents-rows";
import type { LoginReader } from "./agents-rows";
import { memberHiddenPanes } from "./panes";
import { SettingsSurface } from "./surface";

/**
 * The Agents panes: a member's own logins in the You section, and the
 * workspace's logins in the Workspace section, which members without a login
 * of their own use. Both list Claude, then Codex, each with the kind of its
 * login and its menu, or Connect. The row of a refused login says that it
 * stopped working, with Replace. Members and reviewers read the workspace's
 * logins with no control, because credential actions are an owner's or an
 * admin's. A deployment without the key that seals logins says that they open
 * soon, where they would be. `agents-rows.tsx` draws the rows.
 */

/** The agents that a login connects, in the order the panes list them. */
const agents: readonly LoginAgent[] = ["Claude", "Codex"];

/**
 * Each scope's pane, with the drawings of its Connect modal and of its
 * refused login by agent.
 */
export const agentPanes = {
  personal: {
    id: "agents",
    connect: {
      Claude: "product/settings/agents/connect",
      Codex: "product/settings/agents/connect-codex",
    },
    refused: {
      Claude: "product/settings/agents/refused",
      Codex: "product/settings/agents/refused-codex",
    },
  },
  workspace: {
    id: "workspace-agents",
    connect: {
      Claude: "product/settings/workspace-agents/connect",
      Codex: "product/settings/workspace-agents/connect-codex",
    },
    refused: {
      Claude: "product/settings/workspace-agents/refused",
      Codex: "product/settings/workspace-agents/refused-codex",
    },
  },
} as const satisfies Record<
  LoginScope,
  {
    id: string;
    connect: Record<LoginAgent, string>;
    refused: Record<LoginAgent, string>;
  }
>;

/**
 * The pane's layout: the agents' logins under their section, then `after`,
 * such as the personal pane's Favourites section.
 */
function Logins({
  scope,
  rows,
  after,
}: {
  scope: LoginScope;
  rows: (agent: LoginAgent) => ReactNode;
  after?: ReactNode;
}) {
  return (
    <div className="fo-stack">
      <Section title={loginCopy.section} description={loginCopy.intro[scope]}>
        {agents.map((agent) => rows(agent))}
      </Section>
      {after}
    </div>
  );
}

/**
 * An Agents pane in one of its four states, with the modal it opened, with
 * one agent's login refused, or on a deployment that cannot hold logins.
 */
export function AgentsPane({
  scope,
  state,
  viewport,
  screen,
  modal,
  reader = "administrator",
  refused,
  unavailable = false,
  after,
}: {
  scope: LoginScope;
  state: ScreenState;
  viewport: Viewport;
  screen?: string;
  modal?: ReactNode;
  /** Who reads the logins: only the workspace's have a member reader. */
  reader?: LoginReader;
  /** The agent whose connected login Mokly marked as refused, if any. */
  refused?: LoginAgent;
  /** Whether the deployment lacks the key that seals logins. */
  unavailable?: boolean;
  /** The sections under Logins, such as Favourites, once the logins read. */
  after?: ReactNode;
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
      {unavailable ? (
        // Nothing failed and nothing was refused: the deployment cannot seal
        // a login, and every read says so. The pane says the one thing it
        // knows, flush, where its logins would be, with no Try again, as
        // Billing says that it opens soon.
        <section className="fo-notice" role="status">
          {loginCopy.opensSoon}
        </section>
      ) : state === "error" ? (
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
          after={after}
          rows={(agent) => {
            const kind: LoginKind | undefined = logins[agent];
            return (
              <LoginRow
                key={agent}
                agent={agent}
                scope={scope}
                reader={reader}
                refused={refused === agent}
                viewport={viewport}
                connect={agentPanes[scope].connect[agent]}
                {...(kind === undefined ? {} : { kind })}
              />
            );
          }}
        />
      )}
    </SettingsSurface>
  );
}
