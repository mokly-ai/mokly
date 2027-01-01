import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TextInput } from "react-native";

import type { ViewerHostTab } from "@mokly/viewer";

import type { Project, Publication, Session, Workspace } from "../../api/types";
import { AgentIcon } from "../../components/agent-icons";
import type { AgentBranchCreated } from "../../data/agent-branches";
import { useAgentMessagesPaused } from "../../data/configuration-provider";
import type { PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { useAddressSearch } from "../../navigation/address";
import { readQuery } from "../../navigation/query";
import type { ProjectRead } from "../../screens/app/project-route";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import type { AgentAccess } from "../agent-access";
import { AgentPanel } from "../agent-panel";
import type { PanelOwner } from "../panel-owner";

import { agentCopy } from "./copy";
import { useListedBranch } from "./listed-branch";
import { newThreadShows } from "./new-thread-access";
import type { NewThreadShows } from "./new-thread-access";
import { useNoLoginReturn } from "./no-login-return";
import { holdsNotice } from "./refusals";
import { stageBranch } from "./shown-branch";
import { agentsPaneOpen, ownFailedTurn } from "./skipped-login";
import { carryAgentTab, takeAgentTab, takeStart } from "./start-handoff";
import { MountSignal, useStartOpen } from "./start-open";
import { agentView, sheetHeight } from "./state";
import type { AgentView, Spent, TabBranch } from "./state";
import { agentTabId } from "./tab-id";
import { useAgentFollow } from "./use-agent-follow";
import { useAgentTab } from "./use-agent-tab";
import { useMessageContext } from "./use-message-context";
import type { MessageContextState } from "./use-message-context";
import { useSkippedLogin } from "./use-skipped-login";
import { useWorkingStarts } from "./use-working-status";

/** What the viewer screen passes on of the agents panel. */
export interface ViewerAgent {
  access: AgentAccess;
  /** What the Threads panel draws of its +. */
  newThread: NewThreadShows;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  /** Read the project again while a spent notice shows. */
  recheckSpent: () => void;
  /** Whether agent messages are paused, for the cloud machine's status. */
  paused: boolean;
  /**
   * Whether the notice of a refused message stands in a session. A pause is
   * `paused` alone, which ends when messages are on again.
   */
  refused: boolean;
  /** The Agent tab, for a reader who has it. */
  hostTab: ViewerHostTab | undefined;
  /** Make the Agent tab current, for a reader who has it, as its `a` key does. */
  showTab: (() => void) | undefined;
  /** Whether the Agent tab is the right panel's current tab. */
  current: boolean;
  /**
   * Called as the reader opens another thread or branch, which carries the
   * Agent tab while it is current.
   */
  onFollowAgent: ((branch: string) => void) | undefined;
  /** The tab that a start's request names to the package for one render. */
  named: string | undefined;
  /** The context of the stage, also of a pull request's, for each message. */
  context: MessageContextState;
}

/**
 * The agents panel of the viewer: the access rule, the one follow of the
 * shown branch, and the Agent tab in the right panel. After the New thread
 * box sent a message, the viewer of the new thread names the Agent tab once it
 * shows an entry, and opens the right panel's sheet on a phone.
 */
export function useViewerAgent(input: {
  session: Session | undefined;
  project: Project;
  /** The viewer's project read, the one answer of the spent fact. */
  projectRead: ProjectRead;
  workspace: Resource<Workspace>;
  /** The branch of the repository that the viewer shows, which the tab follows. */
  branch: string | undefined;
  /** Whether a read still decides that branch. */
  branchReading: boolean;
  /** Whether that branch has a thread, so Claude can work on it. */
  threaded: boolean;
  /** Open the New thread box. */
  onNewThread: () => void;
  /** The reference on the stage, which the context of a message names. */
  publicationRef: PublicationRef | undefined;
  /** The publication on the stage, for an address that names it. */
  publication: Publication | undefined;
  onRetryWorkspace: () => void;
  /** The right panel's owner, whose tab the Agent tab reads and names. */
  panel: PanelOwner;
  openSettings: (
    pane: SurfaceId,
    opener: "stage-open-billing",
    section?: SettingsSection,
  ) => void;
}): ViewerAgent {
  const { session, project, projectRead, openSettings, branch } = input;
  const readerId = session?.user.id;
  const [started, setStarted] = useState<AgentBranchCreated>();
  const [watched, setWatched] = useState<string>();
  const opening = useStartOpen({
    tab: agentTabId,
    branch,
    panel: input.panel,
  });
  const { request } = opening;

  // The viewer of a thread that a message started takes the answer once, and
  // asks to show the Agent tab. The viewer of a thread or a branch that the
  // reader opened while the Agent tab was current asks to show it again, with
  // no sheet.
  useEffect(() => {
    const taken = takeStart(project.id, branch);
    if (taken) {
      setStarted(taken);
      request(taken.branch.name);
    } else if (branch !== undefined && takeAgentTab(project.id, branch)) {
      request(branch, false);
    }
  }, [project.id, branch, request]);

  const open = input.panel.tab === agentTabId;
  const tabFollow = useMemo(
    () =>
      open
        ? { kind: "open" as const, sessionId: watched }
        : { kind: "closed" as const },
    [open, watched],
  );
  const { access, configuration, watch } = useAgentFollow({
    session,
    project,
    workspace: input.workspace,
    branch,
    tab: tabFollow,
    initial: started,
  });
  const tabAccess =
    access.kind === "hidden" || access.kind === "probing" ? undefined : access;
  const branchId = watch.state?.branchId;
  const notMade =
    watch.state?.branch.status === "ready" && watch.state.branch.value === null;
  const isDefault = branch === project.defaultBranch;
  const listed = useListedBranch({
    projectId: project.id,
    name: branch,
    enabled:
      tabAccess?.kind === "can-start" &&
      notMade &&
      !isDefault &&
      !input.threaded,
  });
  const shown: TabBranch =
    branch !== undefined
      ? {
          kind: "branch",
          name: branch,
          isDefault,
          listed: input.threaded
            ? { status: "ready", value: true }
            : listed.state,
        }
      : { kind: input.branchReading ? "reading" : "none" };
  const onSpent = projectRead.writeSpent;
  const viewed = stageBranch(input.publicationRef, input.publication);
  const context = useMessageContext(viewed);

  const { starts, apply } = useWorkingStarts(watch.apply, started);
  const tab = useAgentTab({
    projectId: project.id,
    branchName: branch,
    branchId,
    apply,
    // A first message works on the shown branch, so the viewer stays on it.
    onStarted: setStarted,
    onSpent,
    context,
    log: watch.state?.events,
  });
  const choose = tab.selectStarted;
  useEffect(() => {
    if (started && started.branch.name === branch) choose(started.session.id);
  }, [started, branch, choose]);

  const paused = useAgentMessagesPaused();
  const view: AgentView | undefined =
    tabAccess === undefined || readerId === undefined
      ? undefined
      : agentView({
          access: tabAccess,
          shown,
          follow: watch.state,
          readerId,
          choice: tab.choice,
          refusals: tab.refusals,
        });
  const current = view?.kind === "agent-branch" ? view.current : undefined;
  const currentSession =
    current && "session" in current ? current.key : undefined;
  useEffect(() => setWatched(currentSession), [currentSession]);
  // The line of a skipped login stands over the reader's own composer.
  const search = useAddressSearch();
  const foot =
    view?.kind === "agent-branch" || view?.kind === "branch-draft"
      ? view.foot.kind
      : undefined;
  const skipped = useSkippedLogin({
    workspaceId: project.workspaceId,
    composer: open && foot === "composer",
    failedTurn: ownFailedTurn(view, watch.state, readerId),
    agentsPane: agentsPaneOpen(search),
  });
  // The settings that the no-login notice opened give the composer back when
  // they close, with its field focused.
  const field = useRef<TextInput>(null);
  const focusField = useCallback(() => field.current?.focus(), []);
  useNoLoginReturn({
    settingsOpen: readQuery(search).settings !== undefined,
    foot,
    clear: tab.forgetNoLogin,
    focus: focusField,
  });

  const hostTab: ViewerHostTab | undefined =
    view && tabAccess && readerId !== undefined
      ? {
          id: agentTabId,
          label: agentCopy.tab,
          icon: <AgentIcon name="agent" size={16} />,
          sheetHeight:
            view.kind === "agent-branch" || view.kind === "branch-draft"
              ? sheetHeight(view.foot)
              : "compact",
          // Its mount tells a start's request that an entry shows.
          content: (
            <MountSignal onMounted={opening.onContentMounted}>
              <AgentPanel
                // A branch change starts the tab's own writes from rest too.
                key={branch ?? ""}
                project={project}
                readerId={readerId}
                access={tabAccess}
                view={view}
                follow={watch.state}
                apply={watch.apply}
                refresh={watch.refresh}
                starts={starts}
                skipped={skipped}
                onRetryWorkspace={input.onRetryWorkspace}
                onRetryListed={listed.reload}
                onNewThread={input.onNewThread}
                tab={tab}
                field={field}
                exits={{
                  openBilling: (section) =>
                    openSettings("billing", "stage-open-billing", section),
                  openAgents: () =>
                    openSettings("agents", "stage-open-billing"),
                  recheckSpent: projectRead.recheck,
                }}
              />
            </MountSignal>
          ),
        }
      : undefined;

  return {
    access,
    newThread: newThreadShows({ access, configuration, session, project }),
    onSpent,
    recheckSpent: projectRead.recheck,
    paused,
    refused: Object.values(tab.refusals).some(holdsNotice),
    hostTab,
    showTab: hostTab === undefined ? undefined : opening.show,
    current: open && hostTab !== undefined,
    onFollowAgent:
      open && hostTab !== undefined
        ? (chosen) => carryAgentTab(project.id, chosen)
        : undefined,
    named: opening.named,
    context,
  };
}
