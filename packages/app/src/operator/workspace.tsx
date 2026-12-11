import type { ReactNode } from "react";

import { planLabel } from "../api/labels";
import type { OperatorWorkspaceDetail } from "../api/types";
import { Action } from "../components/action";
import { formatCount } from "../components/charts/format";
import { StatStrip } from "../components/dashboard/card";
import type { Fact } from "../components/dashboard/card";
import {
  DetailHeader,
  MarkPlaceholder,
  largeMark,
} from "../components/dashboard/detail-header";
import {
  PlanBadge,
  RecordMark,
  StateBadge,
} from "../components/dashboard/record-cells";
import { ErrorDetails } from "../components/error-details";
import { ExternalLink, Pending, StateMessage } from "../components/page-parts";
import { TextBar } from "../components/placeholders";
import { PaneError } from "../components/resource-state";
import { readOperatorWorkspace } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useCompact } from "../layout/viewport";
import { operatorPath } from "../navigation/paths";

import { instantDay, stripeCustomer } from "./format";
import { OperatorRoute, unknownRecord } from "./route";
import { subscriptionState } from "./states";
import { OperatorSurface } from "./surface";
import { WorkspaceActivity } from "./workspace-activity";
import { WorkspacePeople } from "./workspace-people";

/**
 * The workspace's key facts. A workspace with a subscription adds the seats
 * it bills. While the workspace is read, the facts take that form, whose
 * labels are the most the strip holds.
 */
function facts(workspace: OperatorWorkspaceDetail | undefined): Fact[] {
  const seats: Fact[] =
    workspace?.subscription === null
      ? []
      : [
          [
            "Editor seats",
            formatCount(workspace?.editorSeats ?? 0) + " in use",
          ],
          [
            "Collaborator seats",
            formatCount(workspace?.collaboratorSeats ?? 0) + " in use",
          ],
        ];
  return [
    ["Members", formatCount(workspace?.members.length ?? 0)],
    ["Projects", formatCount(workspace?.projects.length ?? 0)],
    ...seats,
    ["Created", workspace === undefined ? "" : instantDay(workspace.createdAt)],
  ];
}

/** The plan and, with a subscription, its state with a dot. */
function Badges({ workspace }: { workspace: OperatorWorkspaceDetail }) {
  const subscription = workspace.subscription;
  const state =
    subscription === null ? undefined : subscriptionState(subscription);
  return (
    <>
      <PlanBadge plan={planLabel(workspace.plan)} />
      {state === undefined ? null : (
        <StateBadge label={state.label} tone={state.tone} />
      )}
    </>
  );
}

/**
 * One workspace, as the catalogue's `workspace-detail-screen.tsx` draws it:
 * its mark, its name as the page's heading over its address in mono, its
 * plan and subscription badges, and its customer in the Stripe Dashboard;
 * then its key facts, its members and GitHub accounts, and its projects,
 * builds and publications. While the workspace is read, `name` holds a bar
 * and the read's name for screen readers.
 */
function WorkspaceRecord({
  workspace,
  name,
}: {
  workspace: OperatorWorkspaceDetail | undefined;
  name?: ReactNode;
}) {
  const compact = useCompact();
  const customer = workspace?.stripeCustomerId ?? null;
  return (
    <>
      <DetailHeader
        {...(compact
          ? {}
          : {
              crumb: { href: operatorPath("workspaces"), label: "Workspaces" },
            })}
        mark={
          workspace === undefined ? (
            <MarkPlaceholder kind="workspace" />
          ) : (
            <RecordMark
              kind="workspace"
              text={workspace.name}
              size={largeMark}
            />
          )
        }
        name={name ?? workspace?.name}
        detail={
          workspace === undefined ? (
            <TextBar width="6em" />
          ) : (
            <span className="fo-mono">{workspace.slug}</span>
          )
        }
        badges={
          workspace === undefined ? (
            <TextBar width="9em" />
          ) : (
            <Badges workspace={workspace} />
          )
        }
        {...(customer === null
          ? {}
          : {
              aside: (
                <ExternalLink
                  to={stripeCustomer(customer)}
                  label="Stripe Dashboard"
                />
              ),
            })}
      />
      <StatStrip
        label="Workspace"
        stats={facts(workspace)}
        waiting={workspace === undefined}
      />
      <WorkspacePeople workspace={workspace} />
      <WorkspaceActivity workspace={workspace} />
    </>
  );
}

/** One workspace in its page, in the state its read is in. */
function WorkspacePane({
  workspace,
  onRetry,
}: {
  workspace: Resource<OperatorWorkspaceDetail>;
  onRetry: () => void;
}) {
  return (
    <OperatorSurface
      part="workspaces"
      screen="operator-workspace"
      {...(workspace.status === "error" ? { title: "Workspace" } : {})}
      documentTitle="Workspace"
      back={{ href: operatorPath("workspaces"), label: "Workspaces" }}
    >
      {workspace.status === "loading" ? (
        <Pending label="Loading this workspace" labelMode="screen-reader-only">
          {(name) => (
            <WorkspaceRecord
              workspace={undefined}
              name={
                <>
                  <TextBar width="8em" />
                  {name}
                </>
              }
            />
          )}
        </Pending>
      ) : workspace.status === "error" && unknownRecord(workspace.error) ? (
        <StateMessage
          title="This workspace is unavailable"
          error
          details={<ErrorDetails reference={workspace.error.requestId} />}
          action={
            <Action
              label="Back to workspaces"
              href={operatorPath("workspaces")}
              tone="primary"
              size="md"
            />
          }
        />
      ) : workspace.status === "error" ? (
        <PaneError
          title="This workspace couldn’t load"
          error={workspace.error}
          onRetry={onRetry}
        />
      ) : (
        <WorkspaceRecord workspace={workspace.value} />
      )}
    </OperatorSurface>
  );
}

function WorkspaceRead({ workspaceId }: { workspaceId: string }) {
  const workspace = useResource(
    () => readOperatorWorkspace(workspaceId),
    "operator-workspace\n" + workspaceId,
  );
  return (
    <WorkspacePane workspace={workspace.state} onRetry={workspace.reload} />
  );
}

/** `/admin/workspaces/:workspaceId`: one workspace, by its ID. */
export function OperatorWorkspaceScreen({
  workspaceId,
}: {
  workspaceId: string;
}) {
  return (
    <OperatorRoute
      waiting={
        <WorkspacePane workspace={{ status: "loading" }} onRetry={() => {}} />
      }
    >
      {() => <WorkspaceRead workspaceId={workspaceId} />}
    </OperatorRoute>
  );
}
