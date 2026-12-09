import { useCallback } from "react";

import { AgentTab } from "@mokly/ui/agent-tab";

import type { Project } from "../api/types";
import type {
  AgentFollowState,
  AgentFollowWrite,
} from "../data/agent-follow-state";
import type { AgentSession } from "../data/agent-sessions";
import {
  hideAgentSessionTab,
  showAgentSessionTab,
} from "../data/agent-sessions";

import { BranchLine } from "./agent/branch-line";
import { noticeCopy } from "./agent/copy";
import { Foot } from "./agent/foot";
import type { FootExits } from "./agent/foot";
import { SessionLog } from "./agent/log";
import { SandboxStart } from "./agent/sandbox-start";
import { startSteps } from "./agent/start-steps";
import { draftKey } from "./agent/state";
import type { AgentView, FootPlace, RowTab, TabAccess } from "./agent/state";
import {
  DraftState,
  NoSessions,
  TabError,
  TabWait,
  TeamCard,
} from "./agent/states";
import { TabRow } from "./agent/tab-row";
import type { AgentTabState } from "./agent/use-agent-tab";

/** What the Agent tab reads and how it reaches the rest of the viewer. */
export interface AgentPanelProps {
  project: Project;
  /** The branch that the viewer shows. */
  branchName: string;
  readerId: string;
  access: TabAccess;
  view: AgentView;
  follow: AgentFollowState | undefined;
  apply: (write: AgentFollowWrite) => void;
  refresh: () => void;
  onRetryWorkspace: () => void;
  tab: AgentTabState;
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
 * lines, the notices and the composer. A branch that Mokly did not make
 * shows a draft, or "No sessions on this branch" to a reviewer.
 */
export function AgentPanel(props: AgentPanelProps) {
  const { project, view, follow, apply, refresh, tab, exits } = props;
  const select = tab.select;
  const closeDraft = tab.closeDraft;

  const hide = useCallback(
    (row: RowTab) => {
      if (!("session" in row)) {
        closeDraft();
        return;
      }
      const sessionId = row.session.id;
      void hideAgentSessionTab(project.id, sessionId).then(
        () => apply({ kind: "hidden", sessionId, hidden: true }),
        () => undefined,
      );
    },
    [project.id, apply, closeDraft],
  );
  const show = useCallback(
    (session: AgentSession) => {
      select(session.id);
      if (!session.hidden) return;
      void showAgentSessionTab(project.id, session.id).then(
        () => apply({ kind: "hidden", sessionId: session.id, hidden: false }),
        () => undefined,
      );
    },
    [project.id, apply, select],
  );

  switch (view.kind) {
    case "wait":
      return (
        <AgentTab>
          <TabWait label={noticeCopy.reading} />
        </AgentTab>
      );
    case "error":
      return (
        <AgentTab>
          <TabError
            error={view.error}
            onRetry={view.read === "branch" ? refresh : props.onRetryWorkspace}
          />
        </AgentTab>
      );
    case "team-card":
      return (
        <AgentTab>
          <TeamCard
            owner={view.owner}
            onOpenBilling={() => exits.openBilling("pool")}
          />
        </AgentTab>
      );
    case "no-sessions":
      return (
        <AgentTab>
          <NoSessions />
        </AgentTab>
      );
    case "branch-draft": {
      const place: FootPlace = {
        kind: "branch-draft",
        branch: props.branchName,
      };
      return (
        <AgentTab
          foot={
            <Foot
              projectId={project.id}
              place={place}
              foot={view.foot}
              tab={tab}
              apply={apply}
              exits={exits}
            />
          }
        >
          <DraftState branch={undefined} />
        </AgentTab>
      );
    }
    case "agent-branch":
      break;
  }

  const { branch, current } = view;
  const canAdd = props.access.kind === "can-start";
  const sessions =
    follow?.sessions.status === "ready" ? follow.sessions.value : [];
  const events = follow?.events?.state;
  const steps = startSteps(branch, project.repository);
  const own =
    current &&
    "session" in current &&
    current.session.starter.id === props.readerId;
  const body =
    current === undefined || current.key === draftKey ? (
      <DraftState branch={current === undefined ? undefined : branch.name} />
    ) : events === undefined || events.status === "loading" ? (
      <TabWait label={noticeCopy.reading} />
    ) : events.status === "error" ? (
      <TabError error={events.error} onRetry={refresh} />
    ) : (
      <SessionLog
        events={events.value}
        readerId={props.readerId}
        onRetry={
          own && canAdd
            ? (message) => tab.sendFrom(tabPlace(current), message)
            : undefined
        }
      >
        {steps && <SandboxStart steps={steps} />}
      </SessionLog>
    );

  return (
    <AgentTab
      head={
        <>
          <TabRow
            tabs={view.tabs}
            current={current}
            sessions={sessions}
            canAdd={canAdd}
            onSelect={select}
            onClose={hide}
            onNewSession={tab.openDraft}
            onShow={show}
          />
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
          />
        )
      }
    >
      {body}
    </AgentTab>
  );
}
