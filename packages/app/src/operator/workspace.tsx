import {
  accountKindLabels,
  planLabel,
  roleLabel,
  visibilityLabel,
} from "../api/labels";
import type { OperatorWorkspaceDetail } from "../api/types";
import { Action } from "../components/action";
import type { RecordColumn } from "../components/controls";
import { ErrorDetails } from "../components/error-details";
import { Pending, Section, StateMessage } from "../components/page-parts";
import { PaneError } from "../components/resource-state";
import { readOperatorWorkspace } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { operatorPath, operatorUserPath } from "../navigation/paths";

import {
  count,
  instantDay,
  instantShortDay,
  stripeCustomer,
  subscriptionState,
} from "./format";
import { Counts, NoneYet, OperatorTable, RecordList } from "./parts";
import type { CountRow } from "./parts";
import { OperatorRoute, unknownRecord } from "./route";
import { OperatorSurface } from "./surface";
import { WorkspaceActivity } from "./workspace-activity";

/**
 * The workspace's plan facts. A workspace with a subscription adds its state
 * and its seats; one without has neither. While the workspace is read, the
 * facts take the form without a subscription, the most common one.
 */
function planFacts(workspace: OperatorWorkspaceDetail | undefined): CountRow[] {
  if (workspace === undefined)
    return [
      ["Address", ""],
      ["Plan", ""],
      ["Created", ""],
    ];
  const subscription = workspace.subscription;
  return [
    ["Address", workspace.slug],
    ["Plan", planLabel(workspace.plan)],
    ...(subscription === null
      ? []
      : ([
          ["Subscription", subscriptionState(subscription)],
          ["Editor seats", count(workspace.editorSeats) + " in use"],
          [
            "Collaborator seats",
            count(workspace.collaboratorSeats) + " in use",
          ],
        ] as const)),
    ["Created", instantDay(workspace.createdAt)],
  ];
}

/** The projects table's columns: no project opens, so it is a table. */
const projectColumns: readonly RecordColumn[] = [
  { key: "name", label: "Project", flex: 1 },
  { key: "detail", label: "Repository", flex: 2, muted: true },
  { key: "published", label: "Last publication", flex: 1, muted: true },
];

/**
 * One workspace: its name as the first heading over its plan facts, with its
 * customer in the Stripe Dashboard where it has one, then its members and its
 * GitHub accounts, its projects, and its recent builds and publications. A
 * project shows only its record, never what it published.
 */
function WorkspaceRecord({
  workspace,
}: {
  workspace: OperatorWorkspaceDetail | undefined;
}) {
  const waiting = workspace === undefined;
  const customer = workspace?.stripeCustomerId ?? null;
  return (
    <div className="fo-stack">
      <Section title={workspace?.name ?? { bar: "8em" }}>
        <Counts
          rows={planFacts(workspace)}
          {...(customer === null
            ? {}
            : {
                link: {
                  label: "Customer",
                  text: "Stripe Dashboard",
                  to: stripeCustomer(customer),
                },
              })}
          waiting={waiting}
        />
      </Section>
      <div className="fo-two-columns">
        <Section title="Members">
          <RecordList
            label="Members"
            rows={(workspace?.members ?? []).map((member) => ({
              id: member.userId,
              title: member.email,
              meta: roleLabel(member.role),
              href: operatorUserPath(member.userId),
            }))}
            waiting={waiting}
          />
        </Section>
        <Section title="GitHub accounts">
          {workspace?.githubAccounts.length === 0 ? (
            <NoneYet>No GitHub accounts yet.</NoneYet>
          ) : (
            <RecordList
              label="GitHub accounts"
              rows={(workspace?.githubAccounts ?? []).map((account) => ({
                id: account.id,
                title: account.account,
                ...(account.state === "suspended"
                  ? { detail: "Suspended" }
                  : {}),
                meta: accountKindLabels[account.accountKind],
              }))}
              waiting={waiting}
            />
          )}
        </Section>
      </div>
      <Section title="Projects">
        {workspace?.projects.length === 0 ? (
          <NoneYet>No projects yet.</NoneYet>
        ) : (
          <OperatorTable
            label="Projects"
            columns={projectColumns}
            rows={(workspace?.projects ?? []).map((project) => ({
              id: project.id,
              cells: {
                name: project.name,
                detail:
                  project.repository +
                  " · " +
                  visibilityLabel(project.visibility),
                published:
                  project.lastPublishedAt === null
                    ? "Not published"
                    : "Published " + instantShortDay(project.lastPublishedAt),
              },
            }))}
            waiting={waiting}
          />
        )}
      </Section>
      <WorkspaceActivity workspace={workspace} />
    </div>
  );
}

/** One workspace in its frame, in the state its read is in. */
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
      title="Workspace"
      back={{ href: operatorPath("workspaces"), label: "Workspaces" }}
    >
      {workspace.status === "loading" ? (
        <Pending label="Loading this workspace" labelMode="screen-reader-only">
          <WorkspaceRecord workspace={undefined} />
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
