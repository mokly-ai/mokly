import { planLabel } from "../api/labels";
import type { OperatorWorkspace } from "../api/types";
import { formatCount } from "../components/charts/format";
import type { ListRow } from "../components/dashboard/list-table";
import {
  PlanBadge,
  RecordCell,
  RecordMark,
} from "../components/dashboard/record-cells";
import { listOperatorWorkspaces } from "../data/operator";
import { operatorWorkspacePath } from "../navigation/paths";

import { instantDay } from "./format";
import { ListPane, ListWait } from "./list";
import type { ListCopy } from "./list";
import { OperatorRoute } from "./route";

/** What the workspaces list says, and its table's columns. */
const workspaces: ListCopy = {
  part: "workspaces",
  screen: "operator-workspaces",
  title: "Workspaces",
  search: { label: "Search by name or address", name: "operator-workspace" },
  noMatch: "No matching workspaces",
  none: "No workspaces yet.",
  loading: "Loading workspaces",
  failed: "Workspaces couldn’t load",
  layout: "workspaces",
  columns: [
    { key: "workspace", label: "Workspace" },
    { key: "plan", label: "Plan" },
    { key: "members", label: "Members", numeric: true },
    { key: "projects", label: "Projects", numeric: true },
    { key: "created", label: "Created" },
  ],
};

/**
 * One workspace as its row reads: its mark, its name in semibold over its
 * address in mono, its plan, its members and projects, and the day it was
 * created. The row opens the workspace.
 */
export function workspaceRow(workspace: OperatorWorkspace): ListRow {
  return {
    id: workspace.id,
    href: operatorWorkspacePath(workspace.id),
    cells: {
      workspace: (
        <RecordCell
          mark={<RecordMark kind="workspace" text={workspace.name} size={32} />}
          title={workspace.name}
          detail={workspace.slug}
          mono
        />
      ),
      plan: <PlanBadge plan={planLabel(workspace.plan)} />,
      members: formatCount(workspace.memberCount),
      projects: formatCount(workspace.projectCount),
      created: instantDay(workspace.createdAt),
    },
  };
}

/** Every workspace, newest first, with a search by name or address. */
export function OperatorWorkspacesScreen() {
  return (
    <OperatorRoute waiting={<ListWait copy={workspaces} />}>
      {() => (
        <ListPane
          copy={workspaces}
          read={listOperatorWorkspaces}
          row={workspaceRow}
        />
      )}
    </OperatorRoute>
  );
}
