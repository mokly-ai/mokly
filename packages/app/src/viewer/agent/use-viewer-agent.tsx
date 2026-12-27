import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TextInput } from "react-native";

import type { ViewerHostTab } from "@mokly/viewer";

import type { Project, Publication, Session, Workspace } from "../../api/types";
import { AgentIcon } from "../../components/agent-icons";
import type { AgentBranchCreated } from "../../data/agent-branches";
import { useAgentMessagesPaused } from "../../data/configuration-provider";
import type { PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { currentSearch, useAddressSearch } from "../../navigation/address";
import { useLateMove } from "../../navigation/late-move";
import { branchPath } from "../../navigation/paths";
import { readQuery } from "../../navigation/query";
import type { ProjectRead } from "../../screens/app/project-route";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import type { AgentAccess } from "../agent-access";
import { AgentPanel } from "../agent-panel";
import { startedHref } from "../carried-address";
import type { PanelOwner } from "../panel-owner";
import { useDraftStart } from "../panels/use-start-from";

import { agentCopy } from "./copy";
import { newBranchShows } from "./new-branch-access";
import type { NewBranchShows } from "./new-branch-access";
import { useNoLoginReturn } from "./no-login-return";
import { shownBranch, stageBranch } from "./shown-branch";
import { agentsPaneOpen, ownFailedTurn } from "./skipped-login";
import {
  carryAgentTab,
  handOffStart,
  takeAgentTab,
  takeStart,
} from "./start-handoff";
import { MountSignal, useStartOpen } from "./start-open";
import { agentView, sheetHeight } from "./state";
import type { AgentView, Spent } from "./state";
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
  /** What the bar draws of New branch's +. */
  newBranch: NewBranchShows;
  /** Show a branch that a start made, for a reader who is still on its page. */
  onStarted: (created: AgentBranchCreated) => void;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  /** Read the project again while a spent notice shows. */
  recheckSpent: () => void;
  /** Whether agent messages are paused, for the cloud machine's status. */
  paused: boolean;
  /**
   * Whether the last message was refused, so that its notice stands. A pause
   * is `paused` alone, which ends when messages are on again.
   */
  refused: boolean;
  /** The Agent tab, for a reader who has it. */
  hostTab: ViewerHostTab | undefined;
  /** Make the Agent tab current, for a reader who has it, as its `a` key does. */
  showTab: (() => void) | undefined;
  /** Whether the Agent tab is the right panel's current tab. */
  current: boolean;
  /**
   * Called as the reader follows an agent branch's row in the branch
   * selector, which carries the Agent tab while it is current.
   */
  onFollowAgent: ((branch: string) => void) | undefined;
  /** The tab that a start's request names to the package for one render. */
  named: string | undefined;
  /** The context of the stage, also of a pull request's, for each message. */
  context: MessageContextState;
}

/**
 * The agents panel of the viewer: the access rule, the one follow of the
 * shown branch, and the Agent tab in the right panel. After a
 * start from a draft or from the New branch dialog, the viewer of the new
 * branch shows the reader's screen, and once it shows an entry, it names the
 * Agent tab and opens the right panel's sheet on a phone.
 */
export function useViewerAgent(input: {
  session: Session | undefined;
  project: Project;
  /** The viewer's project read, the one answer of the spent fact. */
  projectRead: ProjectRead;
  workspace: Resource<Workspace>;
  /** The reference that the viewer shows, whose branch the tab follows. */
  publicationRef: PublicationRef | undefined;
  /** The publication that the viewer shows, for an address that names it. */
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
  const { session, project, projectRead, openSettings } = input;
  const readerId = session?.user.id;
  const branch = shownBranch(input.publicationRef, input.publication);
  const router = useRouter();
  const follow = useLateMove();
  const [started, setStarted] = useState<AgentBranchCreated>();
  const [watched, setWatched] = useState<string>();
  const opening = useStartOpen({
    tab: agentTabId,
    branch,
    panel: input.panel,
  });
  const { request } = opening;

  // The viewer of a branch that a start made takes the start's answer once,
  // and asks to show the Agent tab. The viewer of an agent branch that the
  // reader chose in the branch selector while the Agent tab was current asks
  // to show it again, with no sheet.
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
  const start = useDraftStart({
    projectId: project.id,
    named: branch,
    enabled: tabAccess?.kind === "can-start" && notMade,
  });
  const onSpent = projectRead.writeSpent;
  const viewed = stageBranch(input.publicationRef, input.publication);
  const context = useMessageContext(viewed);

  const onStarted = useCallback(
    (created: AgentBranchCreated) => {
      // An adopted branch is the shown branch, so the viewer stays on it.
      if (created.branch.name === branch) {
        setStarted(created);
        return;
      }
      const { name } = created.branch;
      const address = branchPath(project.workspaceSlug, project.slug, name);
      follow(() => {
        handOffStart(created);
        // The new branch shows the screen that the reader was on.
        const { pathname } = window.location;
        router.push(startedHref(address, pathname, currentSearch()));
      });
    },
    [router, follow, project.workspaceSlug, project.slug, branch],
  );
  const { starts, apply } = useWorkingStarts(watch.apply, started);
  const tab = useAgentTab({
    projectId: project.id,
    branchName: branch,
    branchId,
    apply,
    onStarted,
    onSpent,
    context,
  });
  const choose = tab.select;
  useEffect(() => {
    if (started && started.branch.name === branch) choose(started.session.id);
  }, [started, branch, choose]);

  const paused = useAgentMessagesPaused();
  const view: AgentView | undefined =
    tabAccess === undefined || branch === undefined || readerId === undefined
      ? undefined
      : agentView({
          access: tabAccess,
          follow: watch.state,
          start: start.state,
          readerId,
          choice: tab.choice,
          refusal: tab.refusal,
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
    clear: tab.send.clearError,
    focus: focusField,
  });

  const hostTab: ViewerHostTab | undefined =
    view && tabAccess && branch !== undefined && readerId !== undefined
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
                key={branch}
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
                onRetryStart={start.reload}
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
    newBranch: newBranchShows({ access, configuration, session, project }),
    onStarted,
    onSpent,
    recheckSpent: projectRead.recheck,
    paused,
    refused: tab.refusal !== undefined && tab.refusal.refusal.kind !== "paused",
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
