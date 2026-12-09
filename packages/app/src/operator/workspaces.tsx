import { planLabel } from "../api/labels";
import type { OperatorWorkspace } from "../api/types";
import { listOperatorWorkspaces } from "../data/operator";
import { operatorWorkspacePath } from "../navigation/paths";

import { counted, instantDay } from "./format";
import { ListPane, ListWait } from "./list";
import type { ListCopy } from "./list";
import type { RecordRow } from "./parts";
import { OperatorRoute } from "./route";

/** What the workspaces list says. */
const workspaces: ListCopy = {
  part: "workspaces",
  screen: "operator-workspaces",
  title: "Workspaces",
  search: { label: "Search by name or address", name: "operator-workspace" },
  noMatch: "No matching workspaces",
  none: "No workspaces yet.",
  loading: "Loading workspaces",
  failed: "Workspaces couldn’t load",
};

/**
 * One workspace as its row reads: the name, then its address, its members,
 * its projects and the day it was created, and its plan at the row's end.
 */
export function workspaceRow(workspace: OperatorWorkspace): RecordRow {
  return {
    id: workspace.id,
    title: workspace.name,
    detail: [
      workspace.slug,
      counted(workspace.memberCount, "member"),
      counted(workspace.projectCount, "project"),
      "Created " + instantDay(workspace.createdAt),
    ].join(" · "),
    meta: planLabel(workspace.plan),
    href: operatorWorkspacePath(workspace.id),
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
