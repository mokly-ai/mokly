import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { addresses, sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { workspaces } from "../../../fixtures/publications";
import { Action, Pending, StateMessage } from "../page-parts";
import { TextBar } from "../placeholders";
import { MenuTriggerPlaceholder } from "../settings/row-placeholders";

import { PanelList } from "./panel-rows";
import { ViewerPanelScreen } from "./panel-screen";
import { PanelSearch } from "./panel-search";

const title = "Projects";

/** What the search finds, which names the field. */
const searchLabel = "Find a project";

/**
 * One workspace group: its line, with its name, the GitHub accounts it
 * connects and, for an administrator, the Workspace settings cog at its end,
 * then its projects. The loaded panel and its wait both draw it, each passing
 * its own parts.
 */
function WorkspaceGroup({
  name,
  accounts,
  projects,
  settings,
}: {
  name: ReactNode;
  /** The accounts the workspace connects, when it connects any. */
  accounts?: ReactNode;
  projects: ReactNode;
  /** The Workspace settings cog, for a workspace the reader administers. */
  settings?: ReactNode;
}) {
  return (
    <section className="fo-ref-group">
      <div className="fo-ref-head">
        <span className="fo-ref-name">{name}</span>
        {accounts !== undefined && (
          <span className="fo-ref-detail">{accounts}</span>
        )}
        {settings !== undefined && (
          <span className="fo-ref-head-action">{settings}</span>
        )}
      </div>
      {projects}
    </section>
  );
}

function Workspaces({
  state,
  active,
}: {
  state: ScreenState;
  /** The project that the search's keys are on, which draws the row focus. */
  active?: string;
}) {
  return (
    <>
      {workspaces.map((workspace) => (
        <WorkspaceGroup
          key={workspace.id}
          name={workspace.name}
          accounts={
            workspace.accounts.length > 0
              ? workspace.accounts.join(", ")
              : undefined
          }
          projects={
            state === "empty" && workspace.id === "personal" ? (
              <p className="fo-copy">No projects here yet.</p>
            ) : (
              <PanelList
                label={workspace.name + " projects"}
                rows={workspace.projects.map((project) => ({
                  id: workspace.id + "-" + project.id,
                  title: project.name,
                  active: project.name === active,
                  detail:
                    addresses.root + "/" + workspace.slug + "/" + project.slug,
                  ...(project.name === sample.project
                    ? { current: true, mark: "Current" }
                    : { to: "app/viewer/branch" }),
                }))}
              />
            )
          }
          settings={
            workspace.administrator ? (
              <Action
                instance={"workspace-settings-" + workspace.id}
                label="Workspace settings"
                to="app/settings/workspace"
                icon="settings"
                iconOnly
                tone="quiet"
                size="sm"
              />
            ) : undefined
          }
        />
      ))}
    </>
  );
}

/**
 * One workspace group while the panel's read runs. The workspace's name and
 * the accounts it connects are the read's, so each is a bar in its own line,
 * and a bar cannot wrap as words do, so both fit one line of the narrowest
 * panel at twice the text size. The projects list draws one placeholder row
 * in the row's own frame, and the Workspace settings cog, which only an
 * administrator is offered, is a placeholder over its own square box. The person who creates a
 * workspace owns it, so the wait draws an administrator's form, which
 * connects an account.
 */
function WaitingWorkspace() {
  return (
    <WorkspaceGroup
      name={<TextBar width="5em" />}
      accounts={<TextBar width="5em" />}
      projects={
        <PanelList
          label="Projects"
          rows={[
            {
              id: "waiting",
              title: "",
              detail: "",
              waiting: true,
            },
          ]}
        />
      }
      settings={<MenuTriggerPlaceholder />}
    />
  );
}

/**
 * The panel's footer: Create project and Create workspace. A failed read
 * removes it, so it is in the read's region, and the wait draws both actions
 * disabled.
 */
function ProjectsFoot({ waiting = false }: { waiting?: boolean }) {
  return (
    <div className="fo-panel-foot">
      <Action
        instance="projects-create"
        label="Create project"
        to="app/account/choose-repository"
        tone="primary"
        size="md"
        icon="start"
        disabled={waiting}
      />
      <Action
        instance="projects-create-workspace"
        label="Create workspace"
        to="app/account/create-workspace/returning"
        size="md"
        icon="start"
        disabled={waiting}
      />
    </div>
  );
}

function ProjectsPage({
  state,
  viewport,
  screen,
  query = "",
}: {
  state: ScreenState;
  viewport: Viewport;
  screen?: string;
  /** What the search holds, which no project's name matches. */
  query?: string;
}) {
  const unmatched = query !== "";
  // The desktop search takes the focus as the loaded panel opens, so the
  // Current row is active. A phone's sheet leaves the search unfocused. The
  // empty state's first workspace still lists its projects.
  const listed = (state === "default" || state === "empty") && !unmatched;
  const active = listed && viewport === "desktop" ? sample.project : undefined;
  return (
    <ViewerPanelScreen
      id="app/viewer/menus/projects"
      state={state}
      viewport={viewport}
      title={title}
      close="app/viewer/branch"
      screen={screen}
      search={
        <PanelSearch
          label={searchLabel}
          value={query}
          disabled={state === "loading" || state === "error"}
          viewport={viewport}
        />
      }
      keys={{ rowActive: active !== undefined }}
    >
      <div className="fo-panel-stack">
        {state === "loading" ? (
          // The workspaces are a list too, so one group stands for them. No
          // text place here is the read's, so it is named for screen readers.
          // A failed read removes the footer, so the wait draws it too.
          <Pending label="Loading projects" labelMode="screen-reader-only">
            <WaitingWorkspace />
            <ProjectsFoot waiting />
          </Pending>
        ) : state === "error" ? (
          <StateMessage
            title="Projects couldn’t load"
            error
            reference={failureReference}
            action={
              <Action
                instance="projects-retry"
                label="Try again"
                to="app/viewer/menus/projects"
                tone="primary"
                size="md"
                icon="retry"
              />
            }
          />
        ) : (
          <>
            {unmatched ? (
              <StateMessage title="No project matches">
                Clear the search to see every project.
              </StateMessage>
            ) : (
              <Workspaces state={state} active={active} />
            )}
            <ProjectsFoot />
          </>
        )}
      </div>
    </ViewerPanelScreen>
  );
}

export function ViewerProjectsScreen({ viewport }: { viewport: Viewport }) {
  return <ProjectsPage viewport={viewport} state="default" />;
}

export function ViewerProjectsEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectsPage viewport={viewport} state="empty" />;
}

export function ViewerProjectsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectsPage viewport={viewport} state="loading" />;
}

export function ViewerProjectsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectsPage viewport={viewport} state="error" />;
}

/** The panel whose search matches no project. */
export function ViewerProjectsNoMatchScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectsPage
      viewport={viewport}
      state="default"
      screen="app/viewer/menus/projects/no-match"
      query="billing"
    />
  );
}
