import { MockLink } from "@mokly/mokly";

import { ResponsiveMenu } from "../../../entries/design/responsive-menu.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch, sessions } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action, ExternalLink } from "../page-parts";

/**
 * The head of the Agent tab on an agent branch: the tab row, with one tab
 * for each session that the reader has not hidden, then + and the session
 * history at the row's end, and under it the branch line, with the start
 * branch, the commits and the branch's pull request.
 */

/** The folder of the agents panel's drawings. */
export const agentPath = "product/viewer/standalone/agent";

/** The drawing that shows each session, which its tab opens. */
const sessionPaths = {
  wider: agentPath,
  dark: agentPath + "/reader",
} as const satisfies Record<keyof typeof sessions, string>;

/** One tab of the row: a session's, or a draft's, which says Untitled. */
export interface SessionTab {
  session: keyof typeof sessions | "draft";
  /** Whether the session's turn runs, which its tab's glyph shows. */
  running?: boolean;
}

/** The tab's title, and the drawing that it opens. */
function tabFacts(tab: SessionTab): { id: string; title: string; to: string } {
  return tab.session === "draft"
    ? { id: "draft", title: agentCopy.untitled, to: agentPath + "/draft" }
    : {
        id: sessions[tab.session].id,
        title: sessions[tab.session].title,
        to: sessionPaths[tab.session],
      };
}

/**
 * One tab: a link to its session with the chat glyph, or the running glyph
 * while its turn runs, and its title. The shown tab is the current page, on
 * the surface with a hairline, and holds its ×, which hides the tab for this
 * reader alone. The shown tab's link names the drawing itself.
 */
function TabItem({
  tab,
  current,
  screen,
}: {
  tab: SessionTab;
  current: boolean;
  screen: string;
}) {
  const { id, title, to } = tabFacts(tab);
  return (
    <li className="fo-agent-tab-item" data-current={current ? "" : undefined}>
      <MockLink
        to={current ? screen : to}
        className="fo-agent-tab-link"
        aria-current={current ? "page" : undefined}
      >
        <AgentGlyph name={tab.running ? "running" : "chat"} size={14} />
        <span className="fo-agent-tab-title">{title}</span>
      </MockLink>
      {current && (
        <Action
          instance={"agent-tab-close-" + id}
          label={agentCopy.close(title)}
          icon="close"
          iconOnly
          tone="quiet"
          size="sm"
        />
      )}
    </li>
  );
}

/**
 * The session history at the row's end: its clock, which opens the drawing
 * of the open history, or the history open under its clock on desktop and in
 * a sheet on a phone. It lists every session of the branch, newest first,
 * each with its starter, and a hidden one says so; a press shows its tab.
 */
function HistoryControl({ open }: { open: boolean }) {
  if (!open)
    return (
      <Action
        instance="agent-history"
        label={agentCopy.history}
        icon="history"
        iconOnly
        tone="quiet"
        size="sm"
        to={agentPath + "/history"}
      />
    );
  return (
    <ResponsiveMenu
      moklyInstance="agent-history-menu"
      accessibilityLabel={agentCopy.history}
      title={agentCopy.history}
      icon="history"
      open
      entries={[
        {
          id: sessions.dark.id,
          label: sessions.dark.title,
          detail: sessions.dark.starter + " · " + agentCopy.hidden,
        },
        {
          id: sessions.wider.id,
          label: sessions.wider.title,
          detail: sessions.wider.starter,
        },
      ]}
    />
  );
}

/**
 * The tab row: the reader's tabs, the shown one current, then + ("New
 * session"), which opens a draft tab on the same branch and sandbox, and the
 * session history. A reviewer starts nothing, so a reviewer's row has no +.
 */
export function SessionTabs({
  tabs,
  current,
  screen,
  newSession = true,
  history = false,
}: {
  tabs: readonly SessionTab[];
  /** The index of the shown tab. */
  current: number;
  /** The drawing's own entry path, which the shown tab names. */
  screen: string;
  /** Whether the reader can add a session, which draws the row's +. */
  newSession?: boolean;
  /** Whether the session history is open. */
  history?: boolean;
}) {
  return (
    <nav className="fo-agent-tabs" aria-label={agentCopy.row}>
      <ul className="fo-agent-tab-list">
        {tabs.map((tab, index) => (
          <TabItem
            key={tabFacts(tab).id}
            tab={tab}
            current={index === current}
            screen={screen}
          />
        ))}
      </ul>
      <span className="fo-agent-tabs-end">
        {newSession && (
          <Action
            instance="agent-new-session"
            label={agentCopy.newSession}
            icon="start"
            iconOnly
            tone="quiet"
            size="sm"
            to={agentPath + "/draft"}
          />
        )}
        <HistoryControl open={history} />
      </span>
    </nav>
  );
}

/**
 * What the branch line offers at its end: nothing before the branch is on
 * GitHub, to a reader who cannot add a session, or while Mokly cannot use
 * the reader's GitHub token; Open pull request; Open pull request with its
 * working word and spinner while its request runs; Open pull request
 * reading Try again after a refusal that the same press can pass; or the
 * link to the pull request once it is open.
 */
export type PullRequestOffer =
  "none" | "offered" | "opening" | "retry" | "opened";

/**
 * Open pull request: at rest, it leads to the drawing of its answer. While
 * its request runs, it keeps its place with its working word and the busy
 * spinner, refuses a second press, and a screen reader hears the operation,
 * by the Write in progress rule. After a refusal that the same press can
 * pass, it reads Try again.
 */
function OpenPullRequest({
  offer,
}: {
  offer: Exclude<PullRequestOffer, "none" | "opened">;
}) {
  const opening = agentCopy.openingPullRequest;
  return (
    <Action
      instance="agent-open-pull-request"
      label={
        offer === "opening"
          ? opening.label
          : offer === "retry"
            ? agentCopy.openPullRequestAgain
            : agentCopy.openPullRequest
      }
      tone="secondary"
      size="sm"
      singleLine
      {...(offer === "opening"
        ? { busy: opening.busy }
        : { to: agentPath + "/pull-request" })}
    />
  );
}

/**
 * The branch line under the tab row: the start branch, then the commits of
 * the agent branch and what it offers of its pull request, on their own
 * row under the name. The start branch's name is never shortened: where the
 * line is too narrow, as on a phone, the name wraps, so every reader, also
 * one who cannot hover, reads the whole name. The row of the commits keeps
 * its place whatever its words say.
 */
export function BranchLine({
  commits,
  pullRequest,
}: {
  commits: number;
  pullRequest: PullRequestOffer;
}) {
  return (
    <div className="fo-agent-branch">
      <span className="fo-agent-branch-from">
        <AgentGlyph name="branch" size={14} />
        <span className="fo-agent-branch-name">
          {agentCopy.from} <code>{agentBranch.from}</code>
        </span>
      </span>
      <span className="fo-agent-branch-end">
        <span>{agentCopy.commits(commits)}</span>
        {pullRequest !== "none" && pullRequest !== "opened" && (
          <OpenPullRequest offer={pullRequest} />
        )}
        {pullRequest === "opened" && (
          <ExternalLink
            to={agentBranch.pullRequest.url}
            label={agentCopy.pullRequest(agentBranch.pullRequest.number)}
          />
        )}
      </span>
    </div>
  );
}
