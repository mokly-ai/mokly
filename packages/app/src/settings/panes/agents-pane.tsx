import type { ReactNode } from "react";

import type { Every } from "../../api/data-checks";
import type {
  AgentLogin,
  AgentLoginKind,
  LoginAgent,
  User,
} from "../../api/types";
import { Pending, Section } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import {
  listAccountAgentLogins,
  removeAccountAgentLogin,
  setAccountAgentLogin,
} from "../../data/agent-logins";
import type { Resource } from "../../data/use-resource";
import { useResource } from "../../data/use-resource";

import { accountLogin } from "./agents-forms";
import { LoginRow, WaitingRow } from "./agents-rows";
import type { LoginScope } from "./agents-rows";

/**
 * The Agents panes hold the logins that pay for the model use of the turns of
 * Claude and Codex: `agents` holds the member's own, which this module draws,
 * and `workspace-agents` the workspace's. Both draw their logins through
 * `AgentLogins`, with the words, the kinds and the writes of their own scope.
 */

const agentList = ["claude", "codex"] as const;

/** Every agent that a login connects, in the order the panes list them. */
export const loginAgents: Every<LoginAgent, typeof agentList> = agentList;

/** What the member's own pane says of its logins. */
const personalIntro = "Your sessions use these first.";

/** A pane's layout: each agent's login under Logins, with its own line. */
function Logins({ intro, children }: { intro: string; children: ReactNode }) {
  return (
    <div className="fo-stack">
      <Section title="Logins" description={intro}>
        {children}
      </Section>
    </div>
  );
}

/**
 * A pane's logins while they are read, which the pane and the settings
 * scope's wait both draw: the known words stay, and the row waits.
 */
export function LoginsWait({
  intro,
  administers,
}: {
  intro: string;
  administers: boolean;
}) {
  return (
    <Logins intro={intro}>
      {loginAgents.map((agent) => (
        <WaitingRow key={agent} agent={agent} administers={administers} />
      ))}
    </Logins>
  );
}

/**
 * One pane's logins in each state of their read. A deployment without the key
 * that seals logins answers the read with `operation-unavailable`, which is
 * not a failure of this pane: nothing was pressed and nothing was refused, so
 * the pane says that logins open soon in place of the whole section, with no
 * Try again, as Billing says that it opens soon.
 */
export function AgentLogins<K extends AgentLoginKind>({
  read,
  reload,
  intro,
  scope,
}: {
  read: Resource<AgentLogin[]>;
  /** Read the logins again: Try again, and after a write changed them. */
  reload: () => void;
  intro: string;
  scope: LoginScope<K>;
}) {
  if (read.status === "error" && read.error.reason === "operation-unavailable")
    return (
      <section className="fo-notice" role="status">
        Logins open soon.
      </section>
    );
  return (
    <PaneResource
      resource={read}
      waiting={
        <Pending label="Loading logins" labelMode="screen-reader-only">
          <LoginsWait intro={intro} administers={scope.administers} />
        </Pending>
      }
      failure="Logins couldn’t load"
      onRetry={reload}
    >
      {(logins) => (
        <Logins intro={intro}>
          {loginAgents.map((agent) => (
            <LoginRow
              key={agent}
              agent={agent}
              login={logins.find((login) => login.agent === agent)}
              scope={scope}
              onChanged={reload}
            />
          ))}
        </Logins>
      )}
    </PaneResource>
  );
}

/**
 * The member's own logins, which their turns use first. A member holds every
 * kind of Claude login, a subscription included, and a Codex API key or own
 * endpoint, because Mokly offers no ChatGPT sign-in yet. A member always acts
 * on their own logins.
 */
export function AgentsPane({ user }: { user: User }) {
  const logins = useResource(
    () => listAccountAgentLogins(),
    "agent-logins:" + user.id,
  );
  const scope: LoginScope<AgentLoginKind> = {
    whose: "your",
    kinds: {
      claude: ["subscription", "api-key", "endpoint"],
      codex: ["api-key", "endpoint"],
    },
    administers: true,
    connect: (agent, kind, pasted) =>
      setAccountAgentLogin(agent, accountLogin(kind, pasted)),
    remove: (agent) => removeAccountAgentLogin(agent),
  };
  return (
    <AgentLogins
      read={logins.state}
      reload={logins.reload}
      intro={personalIntro}
      scope={scope}
    />
  );
}

/** The member's own pane while the settings scope loads. */
export function AgentsWait() {
  return <LoginsWait intro={personalIntro} administers />;
}
