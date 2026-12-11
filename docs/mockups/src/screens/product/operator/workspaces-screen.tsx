import type { Viewport } from "@mokly/mokly";

import {
  operatorWorkspaces,
  unmatchedWorkspaceSearch,
} from "../../../fixtures/operator-records";
import type { OperatorWorkspaceRow } from "../../../fixtures/operator-records";
import { RecordCell, RecordMark } from "../dashboard/record-cells";

import type { ListCopy } from "./list-pane";
import { ListPane } from "./list-pane";
import { PlanBadge } from "./record-badges";

/** The catalogue entry of the workspace detail, which every row opens. */
export const workspaceDetailPath = "product/operator/workspaces/detail";

/** The workspaces table's columns. */
const columns = [
  { key: "workspace", label: "Workspace" },
  { key: "plan", label: "Plan" },
  { key: "members", label: "Members", numeric: true },
  { key: "projects", label: "Projects", numeric: true },
  { key: "created", label: "Created" },
] as const;

/**
 * One workspace as its row reads: its mark, its name in semibold over its
 * address in mono, its plan, its members and projects, and the day it was
 * created.
 */
function workspaceRow(workspace: OperatorWorkspaceRow) {
  return {
    id: workspace.id,
    to: workspaceDetailPath,
    cells: {
      workspace: (
        <RecordCell
          mark={
            <RecordMark
              kind="workspace"
              text={workspace.name}
              size={32}
              instance={"operator-workspace-" + workspace.id}
            />
          }
          title={workspace.name}
          detail={workspace.slug}
          mono
        />
      ),
      plan: (
        <PlanBadge
          plan={workspace.plan}
          instance={"operator-plan-" + workspace.id}
        />
      ),
      members: String(workspace.members),
      projects: String(workspace.projects),
      created: workspace.created,
    },
  };
}

const workspaces: ListCopy = {
  pane: "workspaces",
  title: "Workspaces",
  search: { label: "Search by name or address", name: "operator-workspace" },
  unmatched: unmatchedWorkspaceSearch,
  noMatch: "No matching workspaces",
  none: "No workspaces yet.",
  loading: "Loading workspaces",
  failed: "Workspaces couldn’t load",
  layout: "workspaces",
  columns,
  rows: operatorWorkspaces.map(workspaceRow),
};

export function OperatorWorkspacesScreen({ viewport }: { viewport: Viewport }) {
  return <ListPane copy={workspaces} viewport={viewport} state="default" />;
}

/** A search for a name or an address no workspace has. */
export function OperatorWorkspacesEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ListPane copy={workspaces} viewport={viewport} state="empty" />;
}

export function OperatorWorkspacesLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ListPane copy={workspaces} viewport={viewport} state="loading" />;
}

export function OperatorWorkspacesErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ListPane copy={workspaces} viewport={viewport} state="error" />;
}

/** A fresh environment: the list holds no record and no search is given. */
export function OperatorWorkspacesNoneScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ListPane copy={workspaces} viewport={viewport} state="none" />;
}
