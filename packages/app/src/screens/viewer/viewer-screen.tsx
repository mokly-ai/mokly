import { useRouter } from "expo-router";
import { useRef } from "react";

import { useDocumentTitle } from "../../layout/document-title";
import { barPlacement } from "../../viewer/bar";
import { CompactBarProvider, useViewerBarWidth } from "../../viewer/bar-width";
import { useDraftGuard } from "../../viewer/comments/discard";
import { ownReference, shownRef } from "../../viewer/entry-parts";
import { useViewerSlotHandoff } from "../../viewer/handoff";
import { memberAccess } from "../../viewer/member-access";
import { shareTarget } from "../../viewer/share-target";
import { stageCommit } from "../../viewer/stage-commit";

import { useViewerAddressState } from "./address-state";
import { ViewerBody } from "./body";
import { useSlotRefs } from "./carriers";
import { useCloudSlot } from "./cloud-slot";
import {
  useCommitHandoff,
  useHandoffStage,
  useStageLatest,
} from "./commit-handoff";
import { MoreSheet } from "./more-menu";
import { NewBranchHost, newBranchPlace } from "./new-branch-host";
import { useViewerOverlay } from "./overlay-state";
import { usePaletteHost } from "./palette-host";
import { useAddressCorrection, usePanelAddress } from "./panel-address";
import { ViewerPanelHost } from "./panel-host";
import { useViewerPresence } from "./presence";
import { useReferenceRedirect } from "./reference-redirect";
import { useScreenEntry } from "./screen-entry";
import { screenStageView } from "./screen-stage";
import { useViewerSettings } from "./settings-over";
import { accountLabel } from "./slots";
import type { SlotInput } from "./slots";
import { stageKey } from "./stage-key";
import { chromeSubject } from "./subject";
import { useViewerBuild } from "./viewer-build";
import { entryPublication, useViewerCatalogue } from "./viewer-catalogue";
import type { ViewerScreenProps } from "./viewer-screen-props";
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
}: ViewerScreenProps) {
  const router = useRouter();
  const workspaceValue =
    workspace.status === "ready" ? workspace.value : undefined;
  const root = useRef<HTMLDivElement>(null);
  const bar = useViewerBarWidth(root);
  const placement = barPlacement(bar.compact);
  const handoff = useViewerSlotHandoff();
  const named = { publicationId, ref: addressRef, commit, buildId };
  const screen = useScreenEntry({
    session,
    project,
    named,
    pullRequests,
  });
  const { entry, reload, liveScreens, liveStart, behind } = screen;
  const publicationRef = shownRef(addressRef, entry);
  const key = stageKey(project.id, named);
  const change = useCommitHandoff(key);
  const catalogue = useViewerCatalogue(
    project,
    entry,
    handoff.holdReady,
    liveScreens,
    liveStart,
    {
      key,
      reference: publicationRef,
      handoff: change,
    },
  );
  const installed = catalogue.source?.installed;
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

  const guard = useDraftGuard(router, change.cancel);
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

  const screenGo = guard.screenGo(go, state.selection.screen);
  const pick = guard.screenSelect(selectScreen, state.selection.screen);

  const viewed = { session, project, entry, publication, publicationRef };
  const shownScope = installed?.scope ?? viewed;
  const latest = useStageLatest({
    project,
    screen,
    shown: shownScope,
    installed: installed?.scope.entry,
    change,
    guard,
    commit,
    selectedScreen: state.selection.screen,
    leaveSnapshot,
  });
  const presence = useViewerPresence({
    ...viewed,
    ...shownScope,
    pullRequest,
    address,
    placement,
    menu: menus.people,
    menuOpen: menus.slots.menuOpen,
    index: installed?.snapshot.index,
    go: (next, push) => {
      change.cancel();
      screenGo(next, push);
    },
    open: guard.follow,
  });
  const beneath = overlaid.beneath || Boolean(presence.sheet);
  const { openSettings, account } = useViewerSettings(closeMenus, {
    pathname,
    search,
    title: project.name,
  });

  const subject = chromeSubject({
    ...shownScope,
    publication: installed ? entryPublication(shownScope.entry) : publication,
    pullRequest,
    build: build.watch,
  });
  const view = useHandoffStage(
    screenStageView({
      entry,
      project,
      workspace,
      catalogue,
      publicationRef,
      named: publicationId !== undefined,
      member,
      build,
      reload,
      onRetryWorkspace,
      openSwitcher: () => openPanel("switcher"),
      openBilling: () => openSettings("billing", "stage-open-billing"),
    }),
    change,
  );
  const tabs = useViewerTabs({
    ...viewed,
    projectRead,
    workspace,
    onRetryWorkspace,
    openSettings,
    catalogue,
    pullRequest,
    address,
    selectScreen: pick,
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
    latest: latest.offer,
    presence: presence.slot,
    cloud: useCloudSlot(
      viewed,
      catalogue,
      agent,
      onCloudOpen,
      behind ?? latest.head?.stage,
    ),
  };
  const palette = usePaletteHost(address, project.name, catalogue, slots, {
    account,
    go: screenGo,
    openPanel,
    closePanel,
  });
  const stage = (
    <ViewerStage
      key={key}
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
      presence={presence.store}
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
      <CompactBarProvider compact={bar.compact}>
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
