import type { ReactNode } from "react";

import { formError } from "../../api/form-error";
import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneError } from "../../components/resource-state";
import { writeFailure } from "../../components/write-failure";
import { site } from "../../config";
import { discoveryAnswer, grantedDiscovery } from "../../data/agent-discovery";
import { useConfiguration } from "../../data/configuration-provider";
import { useResource } from "../../data/use-resource";
import type { useCreateProject } from "../../local/use-create-project";
import type { ProjectMatch } from "../../local/use-project-match";
import { branchRows } from "../panels/agent-rows";
import type { PanelRow } from "../panels/panel-rows";
import { RefGroup } from "../panels/ref-group";
import { followed, readRefs, rowFor } from "../panels/ref-rows";
import { NoBranches } from "../panels/switcher";

/** What the cloud part's messages do. */
export interface CloudActions {
  /** Follow a published reference's row out of local mode. */
  onFollow: (href: string) => void;
  onSignIn: () => void;
  createProject: ReturnType<typeof useCreateProject>;
}

/**
 * Below the Local group: the matched project's branches and pull requests as
 * rows, or what stands in their place. `rows` holds the groups that the
 * search's keys move through after the Local group, and `message` what the
 * part draws instead of them or while they are empty.
 */
export interface CloudPart {
  groups: { label: string; rows: PanelRow[] }[];
  message?: ReactNode;
}

/** The cloud switcher's waiting groups, while the session or a read runs. */
const waitingGroups = (
  <Pending label="Loading branches" labelMode="screen-reader-only">
    <RefGroup label="Branches" waiting="6em" />
    <RefGroup label="Pull requests" waiting="9em" />
  </Pending>
);

/** In place of the published branches while the app is signed out. */
function SignedOut({ onSignIn }: { onSignIn: () => void }) {
  return (
    <StateMessage
      icon="branch"
      action={
        <Action
          label="Sign in"
          tone="secondary"
          size="md"
          icon="external"
          onPress={onSignIn}
          testID="local-switcher-sign-in"
        />
      }
    >
      Sign in to open this project’s published branches.
    </StateMessage>
  );
}

/** In place of the published branches while the read gets no response. */
function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <StateMessage
      title="You’re offline"
      error
      action={
        <Action
          label="Try again"
          tone="secondary"
          size="md"
          icon="retry"
          onPress={onRetry}
          testID="local-switcher-retry"
        />
      }
    />
  );
}

/**
 * In place of the published branches while no project matches. Create
 * project waits while the read of the reader's workspaces runs, and a failed
 * read stands above it as a refused write.
 */
function NoProject({
  create,
}: {
  create: ReturnType<typeof useCreateProject>;
}) {
  const { error } = create;
  const action = (
    <Action
      label="Create project"
      tone="secondary"
      size="md"
      icon="start"
      onPress={create.press}
      write={{ working: create.working, sendable: true }}
      operation="Opening the create-project step"
      testID="local-switcher-create-project"
    />
  );
  return (
    <StateMessage
      icon="project"
      action={writeFailure(
        error && formError(error, {}).message,
        error,
        action,
      )}
    >
      Create a project to publish this repository’s branches.
    </StateMessage>
  );
}

/**
 * The matched project's references, read as the cloud switcher reads them,
 * once the match has answered, or what stands in their place: Sign in, the
 * offline line, Create project, the cloud switcher's failure, and its
 * waiting groups while the session or a read runs.
 */
export function useCloudPart(
  match: ProjectMatch,
  actions: CloudActions,
): CloudPart {
  const project = match.status === "matched" ? match.project : undefined;
  const discovery = discoveryAnswer(useConfiguration());
  const refs = useResource(
    () =>
      project === undefined
        ? Promise.reject(new Error("no matched project"))
        : readRefs(project.id, grantedDiscovery(discovery)),
    "local-refs:" +
      (project?.id ?? "") +
      (discovery.kind === "on" ? "|agents" : ""),
    project !== undefined && discovery.kind !== "pending",
  );
  switch (match.status) {
    case "reading":
      return { groups: [], message: waitingGroups };
    case "signed-out":
      return { groups: [], message: <SignedOut onSignIn={actions.onSignIn} /> };
    case "offline":
      return { groups: [], message: <Offline onRetry={match.retry} /> };
    case "failed":
      return {
        groups: [],
        message: (
          <PaneError
            title="Branches couldn’t load"
            error={match.error}
            onRetry={match.retry}
          />
        ),
      };
    case "none":
      return {
        groups: [],
        message: <NoProject create={actions.createProject} />,
      };
    case "matched":
      break;
  }
  const { project: matched } = match;
  if (refs.state.status === "loading")
    return { groups: [], message: waitingGroups };
  if (refs.state.status === "error")
    return {
      groups: [],
      message: (
        <PaneError
          title="Branches couldn’t load"
          error={refs.state.error}
          onRetry={refs.reload}
        />
      ),
    };
  const { branches, pullRequests } = refs.state.value;
  const place = {
    workspaceSlug: matched.workspaceSlug,
    projectSlug: matched.slug,
    current: undefined,
    address: undefined,
    follow: actions.onFollow,
  };
  const groups = [
    { label: "Branches", rows: branchRows(branches, place) },
    {
      label: "Pull requests",
      rows: pullRequests.map((row) =>
        followed(
          rowFor(row, matched.workspaceSlug, matched.slug, undefined),
          actions.onFollow,
        ),
      ),
    },
  ];
  const empty = branches.length === 0 && pullRequests.length === 0;
  const setUpPublishing = matched.canAdmin ? site.publishFromCi : undefined;
  return {
    groups,
    ...(empty
      ? { message: <NoBranches setUpPublishing={setUpPublishing} /> }
      : {}),
  };
}
