import type { ReactNode } from "react";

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
 * The Agents panes hold the logins that pay for the model use of Claude's
 * turns: `agents` holds the member's own, which this module draws, and
 * `workspace-agents` the workspace's. Both draw their logins through
 * `AgentLogins`, with the words, the kinds and the writes of their own scope.
 */

/** Claude, the one agent that the panes list a login for. */
export const claude: LoginAgent = "claude";

/** What the member's own pane says of its logins. */
const personalIntro = "Your sessions use these first.";

/** A pane's layout: Claude's login under Logins, with the pane's own line. */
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
      <WaitingRow administers={administers} />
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
          <LoginRow
            login={logins.find((login) => login.agent === claude)}
            scope={scope}
            onChanged={reload}
          />
        </Logins>
      )}
    </PaneResource>
  );
}

/**
 * The member's own logins, which their turns use first. A member holds every
 * kind of login, a Claude subscription included, and always acts on their own.
 */
export function AgentsPane({ user }: { user: User }) {
  const logins = useResource(
    () => listAccountAgentLogins(),
    "agent-logins:" + user.id,
  );
  const scope: LoginScope<AgentLoginKind> = {
    whose: "your",
    kinds: ["subscription", "api-key", "endpoint"],
    administers: true,
    connect: (kind, pasted) =>
      setAccountAgentLogin(claude, accountLogin(kind, pasted)),
    remove: () => removeAccountAgentLogin(claude),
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
