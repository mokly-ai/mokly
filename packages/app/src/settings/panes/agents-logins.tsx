import type { ReactNode } from "react";

import type { Every } from "../../api/data-checks";
import type { AgentLoginKind, LoginAgent } from "../../api/types";
import { Pending, Section } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import type { Resource } from "../../data/use-resource";

import type { LoginsAnswer } from "./agents-read";
import { LoginRow, WaitingRow } from "./agents-rows";
import type { LoginScope } from "./agents-rows";

/**
 * The Agents panes hold the logins that pay for the model use of the turns of
 * Claude and Codex: `agents` holds the member's own, with the Favourites
 * section under them, and `workspace-agents` the workspace's. Both draw their
 * logins through `AgentLogins`, with the words, the kinds and the writes of
 * their own scope.
 */

const agentList = ["claude", "codex"] as const;

/** Every agent that a login connects, in the order the panes list them. */
export const loginAgents: Every<LoginAgent, typeof agentList> = agentList;

/** What a pane read: its logins, and what the sections under them show. */
export interface PaneAnswer<T> {
  logins: LoginsAnswer;
  after: T;
}

/** A pane's layout: its logins, then the sections under them. */
function Layout({ logins, after }: { logins: ReactNode; after?: ReactNode }) {
  return (
    <div className="fo-stack">
      {logins}
      {after}
    </div>
  );
}

/** Each agent's login under Logins, with the pane's own line. */
function Logins({ intro, children }: { intro: string; children: ReactNode }) {
  return (
    <Section title="Logins" description={intro}>
      {children}
    </Section>
  );
}

/**
 * What a pane says in place of its whole Logins section on a deployment
 * without the key that seals logins: nothing was pressed and nothing was
 * refused, so it offers no Try again, as Billing says that it opens soon.
 */
function OpensSoon() {
  return (
    <section className="fo-notice" role="status">
      Logins open soon.
    </section>
  );
}

/**
 * A pane while it reads, which the pane and the settings scope's wait both
 * draw: the known words stay, the rows wait, and so do the sections under
 * them, which `after` draws in their waiting form.
 */
export function LoginsWait({
  intro,
  administers,
  after,
}: {
  intro: string;
  administers: boolean;
  after?: ReactNode;
}) {
  return (
    <Layout
      logins={
        <Logins intro={intro}>
          {loginAgents.map((agent) => (
            <WaitingRow key={agent} agent={agent} administers={administers} />
          ))}
        </Logins>
      }
      after={after}
    />
  );
}

/**
 * One pane in each state of its read, which holds its logins and whatever
 * the sections under them read with them. The pane waits for the whole read
 * and fails with any part of it.
 */
export function AgentLogins<K extends AgentLoginKind, T>({
  read,
  reload,
  intro,
  scope,
  after,
  afterWait,
}: {
  read: Resource<PaneAnswer<T>>;
  /** Read the pane again: Try again, and after a write changed its logins. */
  reload: () => void;
  intro: string;
  scope: LoginScope<K>;
  /** The sections under Logins, from what they read. */
  after?: (value: T) => ReactNode;
  /** Those sections while the pane reads. */
  afterWait?: ReactNode;
}) {
  return (
    <PaneResource
      resource={read}
      waiting={
        <Pending label="Loading agents" labelMode="screen-reader-only">
          <LoginsWait
            intro={intro}
            administers={scope.administers}
            after={afterWait}
          />
        </Pending>
      }
      failure="Agents couldn’t load"
      onRetry={reload}
    >
      {({ logins, after: value }) => {
        const sections = after?.(value);
        if (logins === "unavailable")
          return sections === undefined ? (
            <OpensSoon />
          ) : (
            <Layout logins={<OpensSoon />} after={sections} />
          );
        return (
          <Layout
            logins={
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
            }
            after={sections}
          />
        );
      }}
    </PaneResource>
  );
}
