import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import type { ReactNode } from "react";

import type { Project, Workspace } from "../../api/types";
import { listInstallations } from "../../data/installations";
import { onProjectListWrite } from "../../data/project-list-writes";
import { listProjects } from "../../data/projects";
import { workspaceResourceScope } from "../../data/resource-invalidation";
import { browserTabSchedule, useTabRefresh } from "../../data/tab-refresh";
import type { TabSchedule } from "../../data/tab-refresh";
import { isRefreshing, useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { listWorkspaces } from "../../data/workspaces";

/** One workspace the reader can open, with the projects inside it. */
export interface WorkspaceProjects {
  workspace: Workspace;
  projects: readonly Project[];
  /** The GitHub accounts the workspace connects, joined for one line. */
  accounts: string;
}

/** The project list, as the Projects panel takes it. */
export interface ProjectList {
  state: Resource<WorkspaceProjects[]>;
  /** Read again, unless a read already runs. */
  refresh: () => void;
  /** Read again now, in place of a read that runs. */
  reload: () => void;
}

/** How old the list of a visible tab gets before the tab reads it again. */
export const projectListRefreshMs = 5 * 60 * 1000;

/**
 * The workspaces, their projects, and the GitHub accounts each connects. The
 * accounts are one read across every workspace and only name the group, so a
 * list that could not be read leaves the names out rather than the panel.
 */
async function readWorkspaceProjects(): Promise<WorkspaceProjects[]> {
  const [workspaces, installations] = await Promise.all([
    listWorkspaces(),
    listInstallations().catch(() => []),
  ]);
  return Promise.all(
    workspaces.map(async (workspace) => ({
      workspace,
      projects: await listProjects(workspace.id),
      accounts: installations
        .filter((installation) => installation.workspaceId === workspace.id)
        .map((installation) => installation.account)
        .join(", "),
    })),
  );
}

const Context = createContext<ProjectList | undefined>(undefined);

/**
 * Keeps the reader's project list current in the background while they are in
 * the pages of projects, so the Projects panel opens with it. The layout route
 * of `[workspace]/[project]` mounts this scope, and the router keeps that
 * layout across a move to another project. The list is read as the scope
 * mounts, as `tab-refresh.ts` says while the tab is open, and after a write
 * that changes it. A read again that fails keeps the list that the reader has.
 */
export function ProjectListScope({
  reader,
  schedule = browserTabSchedule,
  children,
}: {
  /** The signed-in reader's ID, or undefined while nobody is known to be. */
  reader: string | undefined;
  /** The tab's visibility, timers and clock, which a test replaces. */
  schedule?: TabSchedule;
  children: ReactNode;
}) {
  const readAt = useRef(0);
  const shown = useRef<Resource<WorkspaceProjects[]>>({ status: "loading" });
  const { state, reload } = useResource(
    async () => {
      try {
        return await readWorkspaceProjects();
      } catch (caught) {
        if (shown.current.status === "ready") return shown.current.value;
        throw caught;
      } finally {
        readAt.current = schedule.now();
      }
    },
    `project-list:${reader ?? ""}`,
    reader !== undefined,
    (groups) =>
      groups.map(({ workspace }) => workspaceResourceScope(workspace.id)),
  );
  useEffect(() => {
    shown.current = state;
  }, [state]);
  const refresh = useCallback(() => {
    if (shown.current.status !== "loading" && !isRefreshing(shown.current))
      reload();
  }, [reload]);
  useTabRefresh(refresh, readAt, schedule, projectListRefreshMs);
  useEffect(() => onProjectListWrite(reload), [reload]);
  const list = useMemo(
    () => ({ state, refresh, reload }),
    [state, refresh, reload],
  );
  return <Context.Provider value={list}>{children}</Context.Provider>;
}

/** The project list of the projects' pages. */
export function useProjectList(): ProjectList {
  const list = useContext(Context);
  if (!list) {
    throw new Error(
      "[app/viewer] useProjectList used outside ProjectListScope",
    );
  }
  return list;
}
