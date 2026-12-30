import { useCallback, useState } from "react";
import type { RefObject } from "react";
import type { TextInput } from "react-native";

import { AgentTab } from "@mokly/ui/agent-tab";

import { formError } from "../api/form-error";
import type { Project } from "../api/types";
import { writeFailure } from "../components/write-failure";
import { getAgentSessionAttachment } from "../data/agent-attachments";
import type {
  AgentFollowState,
  AgentFollowWrite,
} from "../data/agent-follow-state";
import type { AgentSession } from "../data/agent-sessions";
import {
  getAgentTurnFileDiff,
  hideAgentSessionTab,
  showAgentSessionTab,
} from "../data/agent-sessions";
import { alwaysSendable, nothingToDo, useWrite } from "../settings/write";

import { BranchLine } from "./agent/branch-line";
import { Foot } from "./agent/foot";
import type { FootExits } from "./agent/foot";
import { SessionLog } from "./agent/log";
import { draftKey } from "./agent/row-tabs";
import type { RowTab } from "./agent/row-tabs";
import type { SkippedLogin } from "./agent/skipped-login";
import type { AgentView, FootPlace, TabAccess } from "./agent/state";
import {
  DraftState,
  NewThreadState,
  NoSessions,
  TabError,
  TabWait,
  TeamCard,
} from "./agent/states";
import { TabRow } from "./agent/tab-row";
import type { RowWrite } from "./agent/tab-row";
import type { AgentTabState } from "./agent/use-agent-tab";
import { useWorkingStatus } from "./agent/use-working-status";
import { works } from "./agent/working-starts";
import type { WorkingStarts } from "./agent/working-starts";
import { viewerCheckout } from "./upgrade";

/** What the Agent tab reads and how it reaches the rest of the viewer. */
export interface AgentPanelProps {
  project: Project;
  readerId: string;
  access: TabAccess;
  view: AgentView;
  follow: AgentFollowState | undefined;
  apply: (write: AgentFollowWrite) => void;
  refresh: () => void;
  /** Which work starts the tab says to a screen reader; without it, none. */
  starts?: WorkingStarts;
  /** The line of a skipped login over the reader's composer, if any. */
  skipped?: SkippedLogin;
  onRetryWorkspace: () => void;
  /** Repeat the read that says whether Claude can work on the branch. */
  onRetryListed: () => void;
  /** Open the New thread box. */
  onNewThread: () => void;
  tab: AgentTabState;
  /**
   * The composer's message field, which the row's + focuses while the draft
   * tab shows, since the draft is then already open, and which takes the
   * focus when the settings give the composer back.
   */
  field: RefObject<TextInput | null>;
  exits: FootExits;
}

/** The place of a row tab, where the composer would stand. */
function tabPlace(tab: RowTab): FootPlace {
  return "session" in tab
    ? { kind: "session", session: tab.session }
    : { kind: "draft" };
}

/**
 * The Agent tab of the viewer's right panel: the agents panel of the shown
 * branch. On an agent branch its head is the tab row and the branch line, its
 * body the shown session's log or the draft, and under the log stand the
 * lines, the notices and the composer. A branch with no sessions shows a
 * draft, or "No sessions on this branch" to a reviewer.
 */
export function AgentPanel(props: AgentPanelProps) {
  const { project, view, follow, apply, refresh, tab, field, exits } = props;
  const status = useWorkingStatus(props.starts, follow, refresh);
  const select = tab.select;
  const closeDraft = tab.closeDraft;
  // The × and the session history share the tab row's one write, so a show
  // never reads the hidden flag of a session whose hide still runs.
  const rowWrite = useWrite(nothingToDo, alwaysSendable);
  const [acting, setActing] = useState<RowWrite["acting"]>();

  const hide = useCallback(
    (row: RowTab) => {
      if (!("session" in row)) {
        closeDraft();
        return;
      }
      const sessionId = row.session.id;
      setActing("hide");
      void rowWrite.run(async () => {
        await hideAgentSessionTab(project.id, sessionId);
        apply({ kind: "hidden", sessionId, hidden: true });
      });
    },
    [project.id, apply, closeDraft, rowWrite],
  );
  const show = useCallback(
    (session: AgentSession) => {
      select(session.id);
      if (!session.hidden) return;
      setActing("show");
      void rowWrite.run(async () => {
        await showAgentSessionTab(project.id, session.id);
        apply({ kind: "hidden", sessionId: session.id, hidden: false });
      });
    },
    [project.id, apply, select, rowWrite],
  );

  switch (view.kind) {
    case "wait":
      return (
        <AgentTab>
          <TabWait />
        </AgentTab>
      );
    case "error":
      return (
        <AgentTab>
          <TabError
            error={view.error}
            onRetry={
              view.read === "branch"
                ? refresh
                : view.read === "listed"
                  ? props.onRetryListed
                  : props.onRetryWorkspace
            }
          />
        </AgentTab>
      );
    case "team-card":
      return (
        <AgentTab>
          <TeamCard owner={view.owner} checkout={viewerCheckout(project)} />
        </AgentTab>
      );
    case "no-sessions":
    case "new-thread":
      return (
        <AgentTab>
          {view.kind === "new-thread" ? (
            <NewThreadState onNewThread={props.onNewThread} />
          ) : (
            <NoSessions />
          )}
        </AgentTab>
      );
    case "branch-draft":
      return (
        <AgentTab
          foot={
            <Foot
              projectId={project.id}
              place={{ kind: "branch-draft", branch: view.branch }}
              foot={view.foot}
              tab={tab}
              apply={apply}
              exits={exits}
              skipped={props.skipped}
              field={field}
            />
          }
        >
          <DraftState branch={undefined} />
        </AgentTab>
      );
    case "agent-branch":
      break;
  }

  const { branch, current } = view;
  const canAdd = props.access.kind === "can-start";
  const sessions =
    follow?.sessions.status === "ready" ? follow.sessions.value : [];
  const events = follow?.events?.state;
  // Try again under a failed turn is the session starter's own.
  const own =
    current &&
    "session" in current &&
    current.session.starter.id === props.readerId
      ? current.session
      : undefined;
  // No tab is left after a reviewer hid every one; the history brings one back.
  const body =
    current === undefined ? undefined : current.key === draftKey ? (
      <DraftState branch={branch.name} />
    ) : events === undefined || events.status === "loading" ? (
      <TabWait />
    ) : events.status === "error" ? (
      <TabError error={events.error} onRetry={refresh} />
    ) : (
      <SessionLog
        events={events.value}
        readerId={props.readerId}
        onRetry={
          own && canAdd ? (messages) => tab.sendAgain(own, messages) : undefined
        }
        readDiff={
          "session" in current
            ? (turnId, index) =>
                getAgentTurnFileDiff(
                  project.id,
                  current.session.id,
                  turnId,
                  index,
                )
            : undefined
        }
        readAttachment={
          "session" in current
            ? (attachmentId, signal) =>
                getAgentSessionAttachment(
                  project.id,
                  current.session.id,
                  attachmentId,
                  signal,
                )
            : undefined
        }
        waits={"session" in current && works(current.session)}
      />
    );

  return (
    <AgentTab
      status={status}
      head={
        <>
          <div className="fo-agent-head-failure">
            {writeFailure(
              rowWrite.error && formError(rowWrite.error, {}).message,
              rowWrite.error,
              <TabRow
                tabs={view.tabs}
                current={current}
                closable={view.closable}
                sessions={sessions}
                canAdd={canAdd}
                write={{ write: rowWrite, acting }}
                onSelect={select}
                onClose={hide}
                onNewSession={
                  current?.key === draftKey
                    ? () => field.current?.focus()
                    : tab.openDraft
                }
                onShow={show}
              />,
            )}
          </div>
          <BranchLine
            projectId={project.id}
            branch={branch}
            canAdd={canAdd}
            signInRequired={
              props.access.kind === "can-start" && props.access.signInRequired
            }
            onOpened={(pullRequest) =>
              apply({ kind: "pull-request", branchId: branch.id, pullRequest })
            }
          />
        </>
      }
      foot={
        current && (
          <Foot
            projectId={project.id}
            place={tabPlace(current)}
            foot={view.foot}
            tab={tab}
            apply={apply}
            exits={exits}
            skipped={props.skipped}
            field={field}
          />
        )
      }
    >
      {body}
    </AgentTab>
  );
}
