import { useRouter } from "expo-router";

import type { Workspace, Project } from "../../api/types";
import { site } from "../../config";
import type { PublicationRef } from "../../data/publications";
import {
  createWorkspacePath,
  workspaceNewProjectPath,
  projectPath,
  settingsPath,
} from "../../navigation/paths";
import type { ViewerSelection } from "../../viewer/host";
import { ViewerPanel } from "../../viewer/panel";
import { CommandPalette } from "../../viewer/panels/command-palette";
import { FeedbackDialog } from "../../viewer/panels/feedback";
import { isPaletteTab } from "../../viewer/panels/palette-tabs";
import { ProjectsPanel } from "../../viewer/panels/projects";
import { SharePanel } from "../../viewer/panels/share";
import type { ThreadPlace } from "../../viewer/panels/threads-read";
import type { SelectionDefaults, PanelId } from "../../viewer/selection";

import type { PaletteHost } from "./palette-host";

/** Everything the open panel needs; the viewer screen owns all of it. */
export interface PanelInput {
  panel: PanelId;
  project: Project;
  workspaceId: string;
  publicationId?: string;
  /** The address that Share's link names, from `shareTarget`. */
  shareTarget?: string;
  /** Whether the stage shows live screens, which Share links unlisted. */
  live: boolean;
  /** The full SHA of the commit on the stage, whose History row says Current. */
  shownCommit?: string;
  publicationRef?: PublicationRef;
  /**
   * The reference whose own address this is, whose palette row says Current:
   * at one commit, the row leads back to the reference.
   */
  addressRef?: PublicationRef;
  /** The one commit that the address names, which History's row opens. */
  commit?: string;
  refLabel?: string;
  selection: ViewerSelection;
  defaults: SelectionDefaults;
  comparable: boolean;
  /** The ID of the open thread, which Share's link names too. */
  thread?: string;
  onClose: () => void;
  /** The project's threads, for a reader who has them. */
  threads?: ThreadPlace;
  onFollow: (href: string) => void;
  /** Called as the reader opens a branch or a thread in the palette. */
  onFollowAgent?: (branch: string) => void;
  onSelectScreen: (screen?: string) => void;
  /** What the command palette reads of the viewer screen. */
  palette: PaletteHost;
}

const titles = { projects: "Projects", share: "Share" } as const;

/**
 * The one overlay a viewer slot opens.
 *
 * Every panel is total over the states the route can be in: a panel open with
 * nothing to show is not expressible, because each panel owns its own empty
 * state rather than the host guarding whether to draw it at all. The command
 * palette's tabs are one palette, which keeps its search as its tab changes.
 *
 * It is the document's subject while it is open: the viewer beneath is inert
 * and keeps no landmark, exactly as the settings dialog is hosted, and Back or
 * Close dismisses it without changing the publication the stage is showing.
 */
export function ViewerPanelHost(input: PanelInput) {
  const { panel, project } = input;
  const router = useRouter();
  // Setting up publishing is an administrator's action, so only an
  // administrator is offered it.
  const setUpPublishing = project.canAdmin ? site.publishFromCi : undefined;
  const onWorkspaceSettings = (workspace: Workspace) =>
    router.push(
      settingsPath({
        pane: "workspace",
        workspaceSlug: workspace.slug,
      }),
    );
  if (isPaletteTab(panel))
    return (
      <CommandPalette
        input={{
          ...input.palette,
          tab: panel,
          onClose: input.onClose,
          projectId: project.id,
          place: {
            workspaceSlug: project.workspaceSlug,
            projectSlug: project.slug,
            current: input.publicationRef,
            address: input.addressRef,
            threads: input.threads,
            onFollow: input.onFollow,
            onFollowAgent: input.onFollowAgent,
          },
          history: {
            shownCommit: input.shownCommit,
            publicationId: input.publicationId,
            refLabel: input.refLabel,
            publicationRef: input.publicationRef,
            commit: input.commit,
          },
          selected: input.selection.screen,
          // Copy link copies Share's link, where the viewer offers Share.
          ...(input.palette.actions.share
            ? {
                share: {
                  projectId: project.id,
                  publicationId: input.publicationId,
                  target: input.shareTarget,
                  live: input.live,
                  visibility: project.visibility,
                  selection: input.selection,
                  defaults: input.defaults,
                  comparable: input.comparable,
                  thread: input.thread,
                },
              }
            : {}),
          setUpPublishing,
        }}
      />
    );
  if (panel === "feedback") return <FeedbackDialog onClose={input.onClose} />;
  return (
    <ViewerPanel id={panel} title={titles[panel]} onClose={input.onClose}>
      {panel === "projects" && (
        <ProjectsPanel
          workspaceId={input.workspaceId}
          currentProjectId={project.id}
          onOpenProject={(next) =>
            input.onFollow(projectPath(next.workspaceSlug, next.slug))
          }
          onWorkspaceSettings={onWorkspaceSettings}
          onCreateProject={() =>
            input.onFollow(workspaceNewProjectPath(project.workspaceSlug))
          }
          onCreateWorkspace={() => input.onFollow(createWorkspacePath)}
        />
      )}
      {panel === "share" && (
        <SharePanel
          projectId={project.id}
          publicationId={input.publicationId}
          target={input.shareTarget}
          live={input.live}
          visibility={project.visibility}
          selection={input.selection}
          defaults={input.defaults}
          comparable={input.comparable}
          thread={input.thread}
          onSelectScreen={input.onSelectScreen}
        />
      )}
    </ViewerPanel>
  );
}
