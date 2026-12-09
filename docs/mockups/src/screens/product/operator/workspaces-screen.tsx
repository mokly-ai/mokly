import type { Viewport } from "@mokly/mokly";

import {
  operatorWorkspaces,
  unmatchedWorkspaceSearch,
} from "../../../fixtures/operator-records";
import type { OperatorWorkspaceRow } from "../../../fixtures/operator-records";

import type { ListCopy } from "./list-pane";
import { ListPane } from "./list-pane";

/** The catalogue entry of the workspace detail, which every row opens. */
export const workspaceDetailPath = "product/operator/workspaces/detail";

/** A count and its noun, singular for one. */
function count(value: number, noun: string): string {
  return value + " " + noun + (value === 1 ? "" : "s");
}

/**
 * One workspace as its row reads: the name, then its address, its members,
 * its projects and the day it was created, and its plan at the row's end.
 */
function workspaceRow(workspace: OperatorWorkspaceRow) {
  return {
    id: workspace.id,
    title: workspace.name,
    detail: [
      workspace.slug,
      count(workspace.members, "member"),
      count(workspace.projects, "project"),
      "Created " + workspace.created,
    ].join(" · "),
    meta: workspace.plan,
    to: workspaceDetailPath,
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
