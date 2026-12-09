import type { Viewport } from "@mokly/mokly";

import {
  operatorNewWorkspace,
  operatorWorkspace,
} from "../../../fixtures/operator-workspace";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { Pending, Section } from "../page-parts";

import type { RecordColumn } from "./parts";
import { Counts, NoneYet, RecordList, RecordTable } from "./parts";
import { ReadFailed, RecordUnavailable } from "./record-states";
import { OperatorSurface, operatorPath } from "./surface";
import { userDetailPath } from "./users-screen";
import { WorkspaceActivity } from "./workspace-activity";
import { workspaceDetailPath } from "./workspaces-screen";

/**
 * The workspace's plan facts. A Team workspace adds its subscription and its
 * seats; a free one has neither. While the workspace is read, the facts take
 * the free form, the most common one.
 */
function planFacts(state: ScreenState) {
  if (state === "default")
    return [
      ["Address", operatorWorkspace.slug],
      ["Plan", operatorWorkspace.plan],
      ["Subscription", operatorWorkspace.subscription],
      ["Editor seats", operatorWorkspace.editors],
      ["Collaborator seats", operatorWorkspace.collaborators],
      ["Created", operatorWorkspace.created],
    ] as const;
  return [
    ["Address", operatorNewWorkspace.slug],
    ["Plan", operatorNewWorkspace.plan],
    ["Created", operatorNewWorkspace.created],
  ] as const;
}

/** Each member's address and role, each row opening that account. */
function members(state: ScreenState) {
  const people =
    state === "default"
      ? operatorWorkspace.members
      : [operatorNewWorkspace.owner];
  return people.map((person) => ({
    id: person.id,
    title: person.email,
    meta: person.role,
    to: userDetailPath,
  }));
}

/** The projects table's columns: no project opens, so it is a table. */
const projectColumns: readonly RecordColumn[] = [
  { key: "name", label: "Project", flex: 1 },
  { key: "detail", label: "Repository", flex: 2, muted: true },
  { key: "published", label: "Last publication", flex: 1, muted: true },
];

/**
 * One workspace: its name as the first heading over its plan facts, with the
 * customer in the Stripe Dashboard below a paid plan's, then its members and
 * its GitHub accounts, its projects, and its recent builds and publications.
 * A project shows only its record, never what it published.
 */
function WorkspaceRecord({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const paid = state === "default";
  const fresh = state === "empty";
  return (
    <div className="fo-stack">
      <Section
        title={
          waiting
            ? { bar: "8em" }
            : paid
              ? operatorWorkspace.name
              : operatorNewWorkspace.name
        }
      >
        <Counts
          rows={planFacts(state)}
          {...(paid
            ? {
                link: {
                  label: "Customer",
                  text: "Stripe Dashboard",
                  to: operatorWorkspace.stripe,
                },
              }
            : {})}
          waiting={waiting}
        />
      </Section>
      <div className="fo-two-columns">
        <Section title="Members">
          <RecordList
            label="Members"
            instance="operator-workspace-members"
            rows={members(state)}
            waiting={waiting}
          />
        </Section>
        <Section title="GitHub accounts">
          {fresh ? (
            <NoneYet>No GitHub accounts yet.</NoneYet>
          ) : (
            <RecordList
              label="GitHub accounts"
              instance="operator-workspace-github"
              rows={operatorWorkspace.installations.map((account) => ({
                id: account.id,
                title: account.name,
                meta: account.kind,
              }))}
              waiting={waiting}
            />
          )}
        </Section>
      </div>
      <Section title="Projects">
        {fresh ? (
          <NoneYet>No projects yet.</NoneYet>
        ) : (
          <RecordTable
            label="Projects"
            instance="operator-workspace-projects"
            columns={projectColumns}
            rows={operatorWorkspace.projects}
            waiting={waiting}
          />
        )}
      </Section>
      <WorkspaceActivity state={state} />
    </div>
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
      title="Workspace"
      screen={stateScreenPath(workspaceDetailPath, state)}
      back={{ to: operatorPath("workspaces"), label: "Workspaces" }}
    >
      {state === "loading" ? (
        <Pending label="Loading this workspace" labelMode="screen-reader-only">
          <WorkspaceRecord state={state} />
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
        <WorkspaceRecord state={state} />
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
