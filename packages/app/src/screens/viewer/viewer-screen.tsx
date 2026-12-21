import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

import type { Workspace, Project, PullRequest, Session } from "../../api/types";
import { discoveryAnswer } from "../../data/agent-discovery";
import { useConfiguration } from "../../data/configuration-provider";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { useDocumentTitle } from "../../layout/document-title";
import { writeLastProject } from "../../navigation/last-opened";
import { openSettingsOver } from "../../settings/dialog-opening";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import { useViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { barPlacement } from "../../viewer/bar";
import { CompactBarProvider, useViewerBarWidth } from "../../viewer/bar-width";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import { useViewerSlotHandoff } from "../../viewer/handoff";
import { useViewLatest } from "../../viewer/latest";
import { memberAccess } from "../../viewer/member-access";
import { useAccountActions } from "../../viewer/menus";
import { stageView } from "../../viewer/stage-view";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import type { ProjectRead } from "../app/project-route";

import { sharedScreen, useViewerAddressState } from "./address-state";
import { ViewerBody } from "./body";
import { useSlotRefs } from "./carriers";
import { MoreSheet } from "./more-menu";
import { NewBranchHost, newBranchPlace } from "./new-branch-host";
import { useViewerOverlay } from "./overlay-state";
import { usePanelAddress } from "./panel-address";
import { ViewerPanelHost } from "./panel-host";
import { useViewerPresence } from "./presence";
import { useReferenceRedirect } from "./reference-redirect";
import { accountLabel } from "./slots";
import type { SlotInput } from "./slots";
import { chromeSubject } from "./subject";
import { useViewerBuild } from "./viewer-build";
import { useViewerCatalogue } from "./viewer-catalogue";
import { ViewerStage } from "./viewer-stage";

/** The hosted viewer route: catalogue navigation, cloud actions and presence, selected by the URL. */
export function ViewerScreen({
  session,
  project,
  projectRead,
  workspace,
  onRetryWorkspace,
  publicationId,
  publicationRef,
  pullRequest,
  pullRequests,
  buildId,
}: {
  session: Session;
  project: Project;
  /** The project read's own answers, which a spent refusal writes into. */
  projectRead: ProjectRead;
  /** Workspace chrome and the owner-only upgrade action when needed. */
  workspace: Resource<Workspace>;
  onRetryWorkspace: () => void;
  publicationId?: string;
  publicationRef?: PublicationRef;
  pullRequest?: PullRequest;
  /** The route's pull request list, which the entry reads its row from. */
  pullRequests?: Resource<PagedItems<PullRequest>>;
  /** A build address names one build and no publication. */
  buildId?: string;
}) {
  const router = useRouter();
  const workspaceValue =
    workspace.status === "ready" ? workspace.value : undefined;
  const root = useRef<HTMLDivElement>(null);
  const bar = useViewerBarWidth(root);
  // Where this width's composition puts each action: triggers, More's rows, focus return.
  const placement = barPlacement(bar.compact);
  const handoff = useViewerSlotHandoff();
  const discovery = discoveryAnswer(useConfiguration());
  const { entry, reload, onLatest } = useViewerEntry(
    {
      projectId: project.id,
      publicationId,
      ref: publicationRef,
      buildId,
      publishingAllowed: project.publishingAllowed,
      viewSandbox: discovery.kind === "on" && memberAccess(session, project),
    },
    discovery,
    pullRequests,
    project.repositoryConnected,
  );
  const catalogue = useViewerCatalogue(project, entry, handoff.holdReady);
  const { publication } = catalogue;
  const member =
    entry.kind === "agent-branch" || memberAccess(session, project);
  const build = useViewerBuild(project.id, entry, reload, member);
  const address = useViewerAddressState(entry, publication, build.published);
  const { pathname, search, state, corrected, defaults, panel } = address;

  const follow = useCallback((href: string) => router.push(href), [router]);
  const latest = useViewLatest(project, entry, publicationRef, follow);

  const redirect = entry.kind === "redirect" ? entry.publicationId : undefined;
  useReferenceRedirect(redirect, project, router, address);

  useEffect(() => writeLastProject(project.id), [project.id]);

  const refs = useSlotRefs();
  // The stable stage ancestor keeps the viewer and slot controls mounted beneath an overlay.
  const overlaid = useViewerOverlay(address, refs, placement);
  const { dialog, overlay, menus } = overlaid;
  const { closeMenus, sheet } = menus;
  const { go, openPanel, closePanel } = usePanelAddress({
    pathname,
    search,
    defaults,
    selection: state.selection,
    panel,
    closeMenus,
  });

  useEffect(() => {
    if (corrected && !redirect) go(state, false);
  }, [corrected, go, redirect, state]);

  const presence = useViewerPresence({
    session,
    project,
    entry,
    publication,
    pullRequest,
    address,
    placement,
    menu: menus.people,
    menuOpen: menus.slots.menuOpen,
    catalogue: catalogue.hosted,
    go,
    open: follow,
  });
  const beneath = overlaid.beneath || Boolean(presence.sheet);
  // Settings is one entry over the viewer, and it changes only this page's
  // query, so it is written rather than routed like every other panel. The
  // project's name names this page in the way back from the Billing route.
  const openSettings = useCallback(
    (pane: SurfaceId, opener: OverlayOpener, section?: SettingsSection) => {
      closeMenus();
      overlayOpening(opener);
      openSettingsOver(
        pane,
        { pathname, search, title: project.name },
        section,
      );
    },
    [closeMenus, pathname, search, project.name],
  );
  const account = useAccountActions(closeMenus, (pane) =>
    openSettings(pane, "account"),
  );

  const subject = chromeSubject({
    entry,
    publicationRef,
    publication,
    pullRequest,
    build: build.watch,
  });
  const view = stageView({
    entry,
    project,
    workspace,
    access: catalogue.access.state,
    catalogue: catalogue.state,
    liveOrigin: catalogue.liveOrigin,
    isPullRequest: publicationRef?.kind === "pull-request",
    named: publicationId !== undefined,
    member,
    build: build.watch,
    actions: {
      onChoose: () => openPanel("switcher"),
      onRetryEntry: reload,
      onRetryWorkspace,
      onRetryAccess: catalogue.access.retry,
      onRetryBuild: build.retry,
      onCancelled: build.apply,
      onReload: () => window.location.reload(),
      onOpenBilling: () => openSettings("billing", "stage-open-billing"),
    },
  });
  const agent = useViewerAgent({
    session,
    project,
    projectRead,
    workspace,
    publicationRef,
    publication,
    onRetryWorkspace,
    openSettings,
  });
  // A build address shares its build's publication once there is one.
  const shared = publication?.id ?? build.publicationId;
  const heading =
    subject.label === undefined
      ? project.name
      : project.name + " · " + subject.label;
  useDocumentTitle(beneath ? undefined : heading);

  const slots: SlotInput = {
    session,
    project,
    workspace: workspaceValue?.name ?? project.workspaceSlug,
    subject,
    newBranch: newBranchPlace(agent.newBranch, dialog, refs.newBranch),
    view: state.selection.view,
    panel,
    overlayOpen: overlay !== undefined,
    agentCurrent: agent.current,
    placement,
    ...menus.slots,
    shareable: publication?.state === "ready" || build.published === true,
    refs,
    onPanel: openPanel,
    account,
    onLatest: onLatest ?? latest,
    presence: presence.slot,
  };
  const stage = (
    <ViewerStage
      key="publication-viewer"
      entry={entry}
      view={view}
      catalogue={catalogue}
      holdReady={handoff.holdReady}
      selection={state.selection}
      onSelectionChange={(selection) => go({ selection, panel }, false)}
      slots={slots}
      agent={agent}
      presence={catalogue.hosted?.kind === "live" ? undefined : presence.store}
    />
  );

  return (
    <div
      ref={root}
      className="folio-root fo-viewer-screen"
      data-mkc-screen="viewer"
      {...handoff.rootProps}
    >
      {bar.probe}
      <CompactBarProvider compact={bar.compact} labels={bar.labels}>
        <ViewerBody beneath={beneath} heading={heading} stage={stage} />
      </CompactBarProvider>
      {sheet && <MoreSheet input={slots} reader={accountLabel(session.user)} />}
      {presence.sheet}
      {beneath && panel && (
        <ViewerPanelHost
          panel={panel}
          project={project}
          workspaceId={project.workspaceId}
          publicationId={shared}
          buildId={build.buildId}
          publicationRef={publicationRef ?? subject.ref}
          addressRef={publicationRef}
          refLabel={subject.label}
          selection={state.selection}
          defaults={defaults}
          comparable={address.comparable}
          onClose={closePanel}
          onFollow={follow}
          onFollowAgent={agent.onFollowAgent}
          onChoose={() => openPanel("switcher")}
          onSelectScreen={(screen?: string) =>
            go(
              { selection: sharedScreen(state.selection, screen), panel },
              false,
            )
          }
        />
      )}
      {overlaid.beneath &&
        !address.settingsRequested &&
        panel === undefined && (
          <NewBranchHost
            dialog={dialog}
            agent={agent}
            readerId={session.user.id}
            project={project}
            publicationRef={publicationRef}
            publication={publication}
            pullRequest={pullRequest}
            build={build.read}
            openSettings={openSettings}
          />
        )}
    </div>
  );
}
