import { useRouter } from "expo-router";
import { useRef } from "react";

import type { Workspace, Project, PullRequest, Session } from "../../api/types";
import { useBranchSandboxes } from "../../data/branch-sandboxes";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { useDocumentTitle } from "../../layout/document-title";
import { barPlacement } from "../../viewer/bar";
import { CompactBarProvider, useViewerBarWidth } from "../../viewer/bar-width";
import { useDraftGuard } from "../../viewer/comments/discard";
import { ownReference, shownRef } from "../../viewer/entry-parts";
import { useViewerSlotHandoff } from "../../viewer/handoff";
import { useViewLatest } from "../../viewer/latest";
import { memberAccess, provesAccess } from "../../viewer/member-access";
import { shareTarget } from "../../viewer/share-target";
import { stageCommit } from "../../viewer/stage-commit";
import { stageView } from "../../viewer/stage-view";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import type { ProjectRead } from "../app/project-route";

import { useViewerAddressState } from "./address-state";
import { ViewerBody } from "./body";
import { useSlotRefs } from "./carriers";
import { useCloudSlot } from "./cloud-slot";
import { MoreSheet } from "./more-menu";
import { NewBranchHost, newBranchPlace } from "./new-branch-host";
import { useViewerOverlay } from "./overlay-state";
import { usePaletteHost } from "./palette-host";
import { useAddressCorrection, usePanelAddress } from "./panel-address";
import { ViewerPanelHost } from "./panel-host";
import { useViewerPresence } from "./presence";
import { useReferenceRedirect } from "./reference-redirect";
import { useViewerSettings } from "./settings-over";
import { accountLabel } from "./slots";
import type { SlotInput } from "./slots";
import { stageKey } from "./stage-key";
import { chromeSubject } from "./subject";
import { useViewerBuild } from "./viewer-build";
import { useViewerCatalogue } from "./viewer-catalogue";
import { ViewerStage } from "./viewer-stage";
import { useViewerTabs } from "./viewer-tabs";

/** The hosted viewer route: catalogue navigation, cloud actions and presence, selected by the URL. */
export function ViewerScreen({
  session,
  project,
  projectRead,
  workspace,
  onRetryWorkspace,
  publicationId,
  publicationRef: addressRef,
  commit,
  pullRequest,
  pullRequests,
  buildId,
}: {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  /** The project read's own answers, which a spent refusal writes into. */
  projectRead: ProjectRead;
  /** Workspace chrome and the owner-only upgrade action when needed. */
  workspace: Resource<Workspace>;
  onRetryWorkspace: () => void;
  publicationId?: string;
  /** The reference that the address names; a project address names none. */
  publicationRef?: PublicationRef;
  /** The one commit of `publicationRef` that the address names. */
  commit?: string;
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
  const placement = barPlacement(bar.compact);
  const handoff = useViewerSlotHandoff();
  const sandboxes = useBranchSandboxes(session !== undefined);
  const named = { publicationId, ref: addressRef, commit, buildId };
  const { entry, reload, onLatest } = useViewerEntry(
    {
      ...named,
      projectId: project.id,
      publishingAllowed: project.publishingAllowed,
      viewSandbox: sandboxes.viewSandbox,
    },
    sandboxes.discovery,
    pullRequests,
    project.repositoryConnected,
    provesAccess(session, project),
  );
  const publicationRef = shownRef(addressRef, entry);
  const catalogue = useViewerCatalogue(project, entry, handoff.holdReady);
  const { publication } = catalogue;
  const member =
    entry.kind === "agent-branch" || memberAccess(session, project);
  const build = useViewerBuild(project.id, entry, reload, member);
  const shown = { entry, project, address: named, build: build.read };
  const share = shareTarget(shown);
  const address = useViewerAddressState(
    entry,
    publication,
    share,
    build,
    session !== undefined,
  );
  const { pathname, search, state, defaults, panel } = address;

  const guard = useDraftGuard(router);
  const redirect = entry.kind === "redirect" ? entry : undefined;
  useReferenceRedirect(redirect, project, router, address);

  const refs = useSlotRefs();
  const overlaid = useViewerOverlay(address, refs, placement);
  const { dialog, overlay, menus } = overlaid;
  const { closeMenus, sheet } = menus;
  const { onCloudOpen } = menus.slots;
  const written = usePanelAddress({ ...address, closeMenus });
  const { go, openPanel, closePanel, selectScreen, leaveSnapshot } = written;

  useAddressCorrection(address, go, redirect !== undefined);

  const inPlace = guard.inPlace(leaveSnapshot);
  const screenGo = guard.screenGo(go, state.selection.screen);
  const pick = guard.screenSelect(selectScreen, state.selection.screen);
  const actions = { follow: guard.follow, reload: inPlace(reload) };
  const seen = { ref: publicationRef, commit };
  const latest = useViewLatest(project, entry, seen, actions);

  const viewed = { session, project, entry, publication, publicationRef };
  const presence = useViewerPresence({
    ...viewed,
    pullRequest,
    address,
    placement,
    menu: menus.people,
    menuOpen: menus.slots.menuOpen,
    catalogue: catalogue.hosted,
    go: screenGo,
    open: guard.follow,
  });
  const beneath = overlaid.beneath || Boolean(presence.sheet);
  const { openSettings, account } = useViewerSettings(closeMenus, {
    pathname,
    search,
    title: project.name,
  });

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
  const tabs = useViewerTabs({
    ...viewed,
    projectRead,
    workspace,
    onRetryWorkspace,
    openSettings,
    catalogue,
    pullRequest,
    address,
    selectScreen,
    compact: placement.compact,
    guard,
  });
  const { agent, comments } = tabs;
  const heading = [project.name, subject.label].filter(Boolean).join(" · ");
  useDocumentTitle(beneath ? undefined : heading);

  const reader = session && accountLabel(session.user);
  const slots: SlotInput = {
    session,
    project,
    workspace: workspaceValue?.name ?? project.workspaceSlug,
    subject,
    newBranch: newBranchPlace(agent.newBranch, dialog, refs.newBranch),
    panel,
    overlayOpen: overlay !== undefined,
    agentCurrent: agent.current,
    commentsCurrent: comments.current,
    placement,
    ...menus.slots,
    shareable: share !== undefined,
    refs,
    onPanel: openPanel,
    account,
    onLatest: onLatest ? inPlace(onLatest) : latest,
    presence: presence.slot,
    cloud: useCloudSlot(viewed, catalogue, agent, onCloudOpen),
  };
  const palette = usePaletteHost(address, project.name, catalogue, slots, {
    account,
    go: screenGo,
    openPanel,
    closePanel,
  });
  const stage = (
    <ViewerStage
      key={stageKey(project.id, named)}
      entry={entry}
      view={view}
      catalogue={catalogue}
      holdReady={handoff.holdReady}
      selection={state.selection}
      onSelectionChange={(selection) => screenGo({ selection, panel }, false)}
      slots={slots}
      agent={agent}
      comments={comments}
      panel={tabs.panel}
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
      {sheet && <MoreSheet input={slots} reader={reader} />}
      {presence.sheet}
      {beneath && panel && (
        <ViewerPanelHost
          panel={panel}
          project={project}
          workspaceId={project.workspaceId}
          publicationId={publication?.id ?? build.publicationId}
          shareTarget={share}
          live={catalogue.hosted?.kind === "live"}
          shownCommit={stageCommit(entry, build.read)}
          publicationRef={publicationRef ?? subject.ref}
          commit={commit}
          addressRef={ownReference(named, publicationRef)}
          refLabel={subject.label}
          selection={state.selection}
          defaults={defaults}
          comparable={address.comparable}
          thread={comments.thread}
          onClose={closePanel}
          onFollow={guard.follow}
          onFollowAgent={agent.onFollowAgent}
          palette={palette}
          onSelectScreen={pick}
        />
      )}
      {session &&
        overlaid.beneath &&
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
