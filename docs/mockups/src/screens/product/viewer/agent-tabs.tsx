import { mockLink } from "@mokly/mokly";
import { AgentBranchLine } from "@mokly/ui/agent-branch-line";
import { AgentSessionTabs } from "@mokly/ui/agent-session-tabs";
import type { AgentSessionTab } from "@mokly/ui/agent-session-tabs";

import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch, sessions } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action, ExternalLink } from "../page-parts";

import { HistoryControl } from "./agent-history";

/**
 * The head of the Agent tab on an agent branch, in the package's parts: the
 * session tab row, with one tab for each session that the reader has not
 * hidden, then + and the session history at the row's end, and under it the
 * branch line, with the start branch, the commits and the branch's pull
 * request. The registered controls stand in the parts' slots.
 */

/** The folder of the agents panel's drawings. */
export const agentPath = "product/viewer/standalone/agent";

/** The drawing that shows each session, which its tab opens. */
const sessionPaths = {
  wider: agentPath,
  dark: agentPath + "/reader",
} as const satisfies Record<SessionKey, string>;

/** A session of the branch, by its key. */
export type SessionKey = keyof typeof sessions;

/** One tab of the row: a session's, or a draft's, which says Untitled. */
export interface SessionTab {
  session: SessionKey | "draft";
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
 * One tab of the row: a link to its session with the chat glyph, or the
 * running glyph while its turn runs, and its title. The shown tab's link
 * names the drawing itself.
 */
function rowTab(
  tab: SessionTab,
  current: boolean,
  screen: string,
): AgentSessionTab {
  const { id, title, to } = tabFacts(tab);
  return {
    key: id,
    title,
    glyph: <AgentGlyph name={tab.running ? "running" : "chat"} size={14} />,
    href: mockLink(current ? screen : to),
  };
}

/**
 * The reader of a drawing's tab row: whether the reader can start a session,
 * as an owner, admin or member can and a reviewer cannot, which draws the
 * row's + and gives the draft to a reader who hid every tab; the sessions
 * that the reader hid, which the row leaves out and the open history marks
 * Hidden; and the drawing of this reader's open history, where the clock
 * leads, which every reader names.
 */
export interface TabReader {
  canStart: boolean;
  hidden: readonly SessionKey[];
  history: string;
}

/** The drawing of the session history that Cal opened. */
const historyPath = agentPath + "/history";

/** Cal, who starts sessions and hid no tab. */
export const starterReader: TabReader = {
  canStart: true,
  hidden: [],
  history: historyPath,
};

/** Sam, a reviewer, who hid no tab. */
export const reviewerReader: TabReader = {
  canStart: false,
  hidden: [],
  history: historyPath,
};

/**
 * The tabs of a reader's row: each session that the reader did not hide, in
 * the order of the branch, and, for a reader who can start and hid every
 * tab, the draft alone.
 */
export function readerTabs(reader: TabReader): SessionTab[] {
  const shown = (["wider", "dark"] as const)
    .filter((key) => !reader.hidden.includes(key))
    .map((key): SessionTab => ({ session: key }));
  return shown.length === 0 && reader.canStart ? [{ session: "draft" }] : shown;
}

/**
 * The tab row: the reader's tabs, the shown one current, on the surface
 * with a hairline, with its ×, which hides the tab for this reader alone,
 * then + ("New session"), which opens a draft tab on the same branch and
 * sandbox, or, while the draft tab shows, moves the focus to its field and
 * so leads to the drawing itself, and the session history of `reader`. A
 * reviewer starts nothing, so a reviewer's row has no +. The draft that is
 * the row's only tab draws no ×, because it comes back at once.
 */
export function SessionTabs({
  tabs,
  current,
  screen,
  reader,
  history = false,
}: {
  tabs: readonly SessionTab[];
  /** The index of the shown tab. */
  current: number;
  /** The drawing's own entry path, which the shown tab names. */
  screen: string;
  reader: TabReader;
  /** Whether the session history is open. */
  history?: boolean;
}) {
  const shown = tabs[current];
  const closable = !(tabs.length === 1 && shown?.session === "draft");
  const title = shown === undefined ? undefined : tabFacts(shown);
  return (
    <AgentSessionTabs
      label={agentCopy.row}
      tabs={tabs.map((tab, index) => rowTab(tab, index === current, screen))}
      current={title?.id ?? ""}
      close={
        closable &&
        title && (
          <Action
            instance={"agent-tab-close-" + title.id}
            label={agentCopy.close(title.title)}
            icon="close"
            iconOnly
            tone="quiet"
            size="sm"
          />
        )
      }
      end={
        <>
          {reader.canStart && (
            <Action
              instance="agent-new-session"
              label={agentCopy.newSession}
              icon="start"
              iconOnly
              tone="quiet"
              size="sm"
              to={shown?.session === "draft" ? screen : agentPath + "/draft"}
            />
          )}
          <HistoryControl open={history} reader={reader} />
        </>
      }
    />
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
 * the agent branch and what it offers of its pull request, at the line's
 * end, on the name's row while the name leaves room for them and on their
 * own row under it otherwise. The start branch's name is never shortened:
 * where the line is too narrow, as on a phone, the name wraps, so every
 * reader, also one who cannot hover, reads the whole name. The commits keep
 * their place whatever their words say. `from` is the start branch, Cal's
 * `calummoore/sydney-v1` unless a drawing names another.
 */
export function BranchLine({
  commits,
  pullRequest,
  from = agentBranch.from,
}: {
  commits: number;
  pullRequest: PullRequestOffer;
  from?: string;
}) {
  return (
    <AgentBranchLine
      glyph={<AgentGlyph name="branch" size={14} />}
      from={agentCopy.from}
      branch={from}
      commits={agentCopy.commits(commits)}
      end={
        pullRequest === "none" ? undefined : pullRequest === "opened" ? (
          <ExternalLink
            to={agentBranch.pullRequest.url}
            label={agentCopy.pullRequest(agentBranch.pullRequest.number)}
          />
        ) : (
          <OpenPullRequest offer={pullRequest} />
        )
      }
    />
  );
}
