import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { Badge } from "../../../entries/design/badge.mockup";
import {
  operatorNewWorkspace,
  operatorWorkspace,
} from "../../../fixtures/operator-workspace";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { DetailHeader } from "../dashboard/detail-header";
import { RecordMark } from "../dashboard/record-cells";
import { StatStrip } from "../dashboard/stat-strip";
import { ExternalLink, Pending } from "../page-parts";
import { TextBar } from "../placeholders";

import { PlanBadge } from "./record-badges";
import { MarkPlaceholder, largeMark } from "./record-placeholders";
import { ReadFailed, RecordUnavailable } from "./record-states";
import { OperatorSurface, operatorPath } from "./surface";
import { WorkspaceActivity } from "./workspace-activity";
import { WorkspacePeople } from "./workspace-people";
import { workspaceDetailPath } from "./workspaces-screen";

/**
 * The workspace's key facts. A Team workspace adds the seats its
 * subscription bills; a free one has none. While the workspace is read, the
 * facts take the Team form, whose labels are the most the strip holds.
 */
function facts(state: ScreenState) {
  if (state === "empty")
    return [
      ["Members", "1"],
      ["Projects", "0"],
      ["Created", operatorNewWorkspace.created],
    ] as const;
  return [
    ["Members", String(operatorWorkspace.members.length)],
    ["Projects", String(operatorWorkspace.projects.length)],
    ["Editor seats", operatorWorkspace.editors],
    ["Collaborator seats", operatorWorkspace.collaborators],
    ["Created", operatorWorkspace.created],
  ] as const;
}

/** The plan and, for a paid plan, the subscription's state with a dot. */
function Badges({ state }: { state: ScreenState }) {
  if (state === "loading") return <TextBar width="9em" />;
  if (state === "empty")
    return (
      <PlanBadge plan={operatorNewWorkspace.plan} instance="operator-plan" />
    );
  return (
    <>
      <PlanBadge plan={operatorWorkspace.plan} instance="operator-plan" />
      <Badge
        moklyInstance="operator-subscription"
        label={operatorWorkspace.subscription}
        tone="success"
        dot
      />
    </>
  );
}

/**
 * One workspace: its mark, its name as the page's heading over its address
 * in mono, its plan and subscription badges, and the customer in the Stripe
 * Dashboard for a paid plan; then its key facts, its members and GitHub
 * accounts, and its projects, builds and publications. A project shows its
 * record only, never what it published. While the workspace is read, its
 * name is a bar that holds the read's name for screen readers.
 */
function WorkspaceRecord({
  state,
  viewport,
  name,
}: {
  state: ScreenState;
  viewport: Viewport;
  name?: ReactNode;
}) {
  const waiting = state === "loading";
  const record = state === "empty" ? operatorNewWorkspace : operatorWorkspace;
  return (
    <>
      <DetailHeader
        {...(viewport === "desktop"
          ? { crumb: { to: operatorPath("workspaces"), label: "Workspaces" } }
          : {})}
        mark={
          waiting ? (
            <MarkPlaceholder kind="workspace" />
          ) : (
            <RecordMark
              kind="workspace"
              text={record.name}
              size={largeMark}
              instance="operator-workspace-mark"
            />
          )
        }
        name={name ?? record.name}
        detail={
          waiting ? (
            <TextBar width="6em" />
          ) : (
            <span className="fo-mono">{record.slug}</span>
          )
        }
        badges={<Badges state={state} />}
        {...(state === "default"
          ? {
              aside: (
                <ExternalLink
                  to={operatorWorkspace.stripe}
                  label="Stripe Dashboard"
                />
              ),
            }
          : {})}
      />
      <StatStrip label="Workspace" stats={facts(state)} waiting={waiting} />
      <WorkspacePeople state={state} />
      <WorkspaceActivity state={state} />
    </>
  );
}

/** A detail's states, and the record the API answers not-found for. */
type DetailState = ScreenState | "not-found";

function WorkspaceDetailPane({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: DetailState;
}) {
  return (
    <OperatorSurface
      pane="workspaces"
      viewport={viewport}
      {...(state === "error" || state === "not-found"
        ? { title: "Workspace" }
        : {})}
      screen={stateScreenPath(workspaceDetailPath, state)}
      back={{ to: operatorPath("workspaces"), label: "Workspaces" }}
    >
      {state === "loading" ? (
        <Pending label="Loading this workspace" labelMode="screen-reader-only">
          {(name) => (
            <WorkspaceRecord
              state={state}
              viewport={viewport}
              name={
                <>
                  <TextBar width="8em" />
                  {name}
                </>
              }
            />
          )}
        </Pending>
      ) : state === "not-found" ? (
        <RecordUnavailable
          title="This workspace is unavailable"
          back={{ to: operatorPath("workspaces"), label: "Back to workspaces" }}
        />
      ) : state === "error" ? (
        <ReadFailed
          title="This workspace couldn’t load"
          retry={workspaceDetailPath}
        />
      ) : (
        <WorkspaceRecord state={state} viewport={viewport} />
      )}
    </OperatorSurface>
  );
}

export function OperatorWorkspaceScreen({ viewport }: { viewport: Viewport }) {
  return <WorkspaceDetailPane viewport={viewport} state="default" />;
}

/** A free workspace with no project, GitHub account or build yet. */
export function OperatorWorkspaceEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <WorkspaceDetailPane viewport={viewport} state="empty" />;
}

export function OperatorWorkspaceLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <WorkspaceDetailPane viewport={viewport} state="loading" />;
}

export function OperatorWorkspaceErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <WorkspaceDetailPane viewport={viewport} state="error" />;
}

/** A workspace that never existed or was deleted: the API answers not-found. */
export function OperatorWorkspaceNotFoundScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <WorkspaceDetailPane viewport={viewport} state="not-found" />;
}
