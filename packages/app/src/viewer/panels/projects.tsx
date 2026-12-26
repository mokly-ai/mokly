import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { Workspace, Project } from "../../api/types";
import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { TextBar } from "../../components/placeholders";
import { PaneResource } from "../../components/resource-state";
import { appAddress } from "../../config";
import { projectPath } from "../../navigation/paths";
import { MenuTriggerPlaceholder } from "../../settings/panes/row-placeholders";

import { PanelList } from "./panel-rows";
import { useProjectList } from "./project-list";
import type { WorkspaceProjects } from "./project-list";
import { matching } from "./ref-rows";
import { SearchList } from "./search-list";
import type { ListGroup } from "./search-list";

/** What the search finds, which names the field. */
const searchLabel = "Find a project";

function administers(workspace: Workspace): boolean {
  return workspace.role === "owner" || workspace.role === "admin";
}

/**
 * One workspace group: its line, with its name, the GitHub accounts it
 * connects and, for an administrator, the Workspace settings cog at its end,
 * then its projects. The loaded panel and its wait both draw it, each passing
 * its own parts, as the catalogue's `WorkspaceGroup` does.
 */
function WorkspaceGroup({
  name,
  accounts,
  projects,
  settings,
}: {
  name: ReactNode;
  /** The accounts the workspace connects; empty when it connects none. */
  accounts: ReactNode;
  projects: ReactNode;
  /** The Workspace settings cog, for a workspace the reader administers. */
  settings?: ReactNode;
}) {
  return (
    <section className="fo-ref-group">
      <div className="fo-ref-head">
        <span className="fo-ref-name">{name}</span>
        {accounts && <span className="fo-ref-detail">{accounts}</span>}
        {settings !== undefined && (
          <span className="fo-ref-head-action">{settings}</span>
        )}
      </div>
      {projects}
    </section>
  );
}

/** One workspace's group of the searched list. */
interface WorkspaceRows extends ListGroup {
  id: string;
  found: WorkspaceProjects;
}

/**
 * Each workspace with the rows of its projects whose name holds the search.
 * The project the reader is in takes the neutral fill and says Current, and
 * every other project is a link. Without a search, a workspace with no project
 * keeps its group. A search leaves out each workspace that it finds nothing in.
 */
function workspaceRows(
  items: readonly WorkspaceProjects[],
  query: string,
  currentProjectId: string,
  onOpenProject: (project: Project) => void,
): WorkspaceRows[] {
  const groups = items.map((found): WorkspaceRows => ({
    id: found.workspace.id,
    label: found.workspace.name,
    found,
    rows: matching(
      found.projects.map((project) => {
        const path = projectPath(project.workspaceSlug, project.slug);
        return {
          id: project.id,
          title: project.name,
          detail: appAddress(path),
          ...(project.id === currentProjectId
            ? { current: true, mark: "Current" }
            : { href: path, onFollow: () => onOpenProject(project) }),
        };
      }),
      query,
    ),
  }));
  return query.trim() === ""
    ? groups
    : groups.filter((group) => group.rows.length > 0);
}

/**
 * One workspace group while the panel's read runs. The workspace's name and
 * the accounts it connects are the read's, so each is a bar in its own line.
 * The projects list draws one placeholder row in the row's own frame, and
 * the Workspace settings cog, which only an administrator is offered, is a
 * placeholder over its own square box. The person who creates a workspace
 * owns it, so the wait draws an administrator's form, which connects an
 * account.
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
              waiting: true,
              title: "",
              detail: "",
            },
          ]}
        />
      }
      settings={<MenuTriggerPlaceholder />}
    />
  );
}

/**
 * The workspaces the reader can reach and the projects inside each one. The
 * product has no workspace page, so this panel is where a workspace is
 * administered from and where the next project and the next workspace are
 * created. The project's pages keep the list current, as `project-list.tsx`
 * says, so the panel opens with it and waits only while the first read runs.
 *
 * The search keeps the keyboard, as `SearchList` gives it, and finds projects
 * by their names. Its active row is the project the reader is in until the
 * reader moves or edits.
 */
export function ProjectsPanel({
  workspaceId,
  currentProjectId,
  onOpenProject,
  onWorkspaceSettings,
  onCreateProject,
  onCreateWorkspace,
}: {
  workspaceId: string;
  currentProjectId: string;
  onOpenProject: (project: Project) => void;
  onWorkspaceSettings: (workspace: Workspace) => void;
  onCreateProject: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
}) {
  const { state, refresh, reload } = useProjectList();
  useEffect(() => refresh(), [refresh]);
  const [query, setQuery] = useState("");
  const ready = state.status === "ready";
  const groups = workspaceRows(
    ready ? state.value : [],
    query,
    currentProjectId,
    onOpenProject,
  );
  // A failed read removes the footer, so the footer is in the read's region:
  // the wait draws it with both actions disabled, and the loaded panel draws
  // it live.
  const foot = (waiting: boolean) => (
    <div className="fo-panel-foot">
      <Action
        label="Create project"
        tone="primary"
        size="md"
        icon="start"
        disabled={waiting}
        onPress={() => onCreateProject(workspaceId)}
        testID="projects-create"
      />
      <Action
        label="Create workspace"
        size="md"
        icon="start"
        disabled={waiting}
        onPress={onCreateWorkspace}
        testID="projects-create-workspace"
      />
    </div>
  );
  return (
    <SearchList
      field={{ label: searchLabel, disabled: !ready }}
      query={query}
      onQuery={setQuery}
      groups={groups}
      start={currentProjectId}
      listName="Projects"
      drawGroup={({ found: { workspace, accounts } }, options) => (
        <WorkspaceGroup
          name={workspace.name}
          accounts={accounts}
          projects={options || <p className="fo-copy">No projects here yet.</p>}
          settings={
            administers(workspace) ? (
              <Action
                label="Workspace settings"
                icon="settings"
                iconOnly
                tone="quiet"
                size="sm"
                onPress={() => onWorkspaceSettings(workspace)}
                testID={"workspace-settings-" + workspace.id}
              />
            ) : undefined
          }
        />
      )}
    >
      {({ listbox }) => (
        <PaneResource
          resource={state}
          waiting={
            // The workspaces are a list too, so one group stands for them. No
            // text place here is the read's, so it is named for screen readers.
            <Pending label="Loading projects" labelMode="screen-reader-only">
              <WaitingWorkspace />
              {foot(true)}
            </Pending>
          }
          failure="Projects couldn’t load"
          onRetry={reload}
        >
          {(items) => (
            <>
              {items.length === 0 ? (
                <StateMessage title="No workspaces yet" icon="workspace" />
              ) : groups.length === 0 ? (
                <StateMessage title="No project matches">
                  Clear the search to see every project.
                </StateMessage>
              ) : (
                listbox
              )}
              {foot(false)}
            </>
          )}
        </PaneResource>
      )}
    </SearchList>
  );
}
