import type { ReactElement, ReactNode } from "react";

import type { ApiError } from "../api/errors";
import type { Build, Workspace, Project } from "../api/types";
import type { Resource } from "../data/use-resource";

import type { AccessState } from "./access";
import { buildStageView } from "./build-stage";
import type { BuildWatch } from "./build-watch";
import { catalogueReadiness } from "./catalogue-readiness";
import type { ReadinessCatalogue } from "./catalogue-readiness";
import type { ViewerEntry } from "./entry";
import { ForkPullRequest } from "./fork-card";
import type { ViewerStatus } from "./host";
import { stageStatus } from "./resolution";
import {
  AccessBlocked,
  AccessRefused,
  ClosedPullRequest,
  FailedPublication,
  PublishingOnTeam,
  StageError,
  UnavailablePublication,
} from "./stage";
import { StageWait } from "./stage-card";
import { planRefusalFailure, unpublishedStage } from "./stage-view-decision";
import type { UnpublishedStage } from "./stage-view-decision";
import { VersionFailure } from "./version-failure";
import { NothingToShow, ViewSandboxCard } from "./view-sandbox-stage";
import { workspaceRole } from "./workspace-role";

/** What the stage reports and what it draws for one resolved address. */
export interface StageView {
  status: ViewerStatus;
  message?: ReactNode;
}

export type StageCatalogue = ReadinessCatalogue;

/** What the reader can do about each state the stage can be in. */
export interface StageActions {
  onChoose: () => void;
  onRetryEntry: () => void;
  onRetryWorkspace: () => void;
  onRetryAccess: () => void;
  /** Repeat a first build read that failed. */
  onRetryBuild: () => void;
  /** Show the build a cancellation answered with. */
  onCancelled: (build: Build) => void;
  /** Reload the document at the same address, which loads the current viewer. */
  onReload: () => void;
  /** Open Billing over the viewer, from a view sandbox's minutes refusal. */
  onOpenBilling: () => void;
}

/**
 * The workspace read failed for another reason than `not-found`. Whoever
 * reads the plan card may be an owner, so the card gives way to that read's
 * own Try again rather than guess which copy is theirs.
 */
function unreadableWorkspace(
  error: ApiError,
  actions: StageActions,
): StageView {
  return {
    status: "unavailable",
    message: (
      <StageError
        title="This workspace couldn’t load"
        error={error}
        onRetry={actions.onRetryWorkspace}
      />
    ),
  };
}

/**
 * The card an unpublished address draws once no read is still deciding it.
 * The return type excludes nothing-drawn, so a card the decision gains fails
 * to compile here until it is drawn.
 */
function unpublishedCard(
  stage: Exclude<
    UnpublishedStage,
    { kind: "pending-workspace" | "unreadable-workspace" }
  >,
  project: Project,
  isPullRequest: boolean,
  actions: StageActions,
): ReactElement {
  switch (stage.kind) {
    case "closed-pull-request":
      return (
        <ClosedPullRequest state={stage.state} onChoose={actions.onChoose} />
      );
    case "fork-pull-request":
      return <ForkPullRequest onChoose={actions.onChoose} />;
    case "plan-required":
      return (
        <PublishingOnTeam
          project={project}
          canUpgrade={stage.canUpgrade}
          onChoose={actions.onChoose}
        />
      );
    case "nothing":
      return <NothingToShow pullRequest={isPullRequest} />;
  }
}

/**
 * A ready publication: the access exchange, then the index read, then the
 * package. The index read shows the exchange's pending card, and a failed
 * read is a refusal another press can fix, because Try again repeats the
 * exchange and then the read. A version failure of the index or of a detail
 * replaces the package until a new source or a reload.
 */
function readyView(
  access: AccessState,
  catalogue: StageCatalogue,
  catalogueUrl: string,
  actions: StageActions,
  source?: "live",
): StageView {
  const readiness = catalogueReadiness(access, catalogue);
  switch (readiness.kind) {
    case "ready":
      return { status: "ready" };
    case "opening":
      return {
        status: "loading",
        message: <StageWait label="Opening the catalogue" />,
      };
    case "refused":
      return {
        status: "unavailable",
        message: (
          <AccessRefused
            error={readiness.error}
            onRetry={actions.onRetryAccess}
            source={source}
          />
        ),
      };
    case "failed":
      return {
        status: "unavailable",
        message: <AccessRefused onRetry={actions.onRetryAccess} />,
      };
    case "blocked":
      return {
        status: "unavailable",
        message: <AccessBlocked catalogueUrl={catalogueUrl} />,
      };
    case "version":
      return {
        status: "unavailable",
        message: (
          <VersionFailure
            details={readiness.failure.details}
            onReload={actions.onReload}
          />
        ),
      };
  }
}

/** What the stage shows for one resolved address and its access state. */
export function stageView(input: {
  entry: ViewerEntry;
  project: Project;
  /** Workspace ownership for the upgrade action when publishing is gated. */
  workspace: Resource<Workspace>;
  access: AccessState;
  /** The stage's catalogue readiness and any version failure. */
  catalogue: StageCatalogue;
  liveOrigin?: string;
  isPullRequest: boolean;
  /** Whether the address named a publication; a standalone entry names none. */
  named: boolean;
  /** Whether the reader has member access, which builds are shown to. */
  member: boolean;
  /** The build the entry chose, as it has been read so far. */
  build: BuildWatch;
  actions: StageActions;
}): StageView {
  const { entry: resolved, project, workspace, access, actions } = input;
  const entry = resolved.kind === "agent-branch" ? resolved.stage : resolved;
  const origin = input.liveOrigin ?? "";
  const live = () =>
    readyView(access, input.catalogue, origin, actions, "live");
  if (entry.kind === "live") return live();
  if (entry.kind === "view-sandbox") {
    const { sandbox } = entry;
    if (sandbox.kind === "live") return live();
    return {
      status: "unpublished",
      message: (
        <ViewSandboxCard
          stage={sandbox}
          project={project}
          owner={workspaceRole(workspace).kind === "owner"}
          onRetry={entry.onRetry ?? actions.onRetryEntry}
          onOpenBilling={actions.onOpenBilling}
        />
      ),
    };
  }
  if (entry.kind === "build") {
    const role = workspaceRole(workspace);
    const shown =
      input.build.status === "ready" ? input.build.build : undefined;
    const failure = planRefusalFailure(shown, role);
    if (failure) return unreadableWorkspace(failure, actions);
    return buildStageView({ watch: input.build, project, role, actions });
  }
  if (entry.kind === "loading" || entry.kind === "redirect") {
    return {
      status: "loading",
      message: <StageWait label="Loading publication" />,
    };
  }
  if (entry.kind === "error") {
    return {
      status: "unavailable",
      message: (
        <StageError
          title={
            input.named
              ? "This publication couldn’t load"
              : "This project couldn’t load"
          }
          error={entry.error}
          onRetry={actions.onRetryEntry}
        />
      ),
    };
  }
  if (entry.kind === "missing") {
    return {
      status: "unavailable",
      message: <UnavailablePublication onChoose={actions.onChoose} />,
    };
  }
  if (entry.kind === "unpublished") {
    const unpublished = unpublishedStage(
      project,
      workspace,
      input.isPullRequest,
      { closed: entry.closed, fork: entry.fork },
    );
    if (unpublished.kind === "pending-workspace") {
      return {
        status: "loading",
        message: <StageWait label="Checking publishing access" />,
      };
    }
    if (unpublished.kind === "unreadable-workspace") {
      return unreadableWorkspace(unpublished.error, actions);
    }
    return {
      status: "unpublished",
      message: unpublishedCard(
        unpublished,
        project,
        input.isPullRequest,
        actions,
      ),
    };
  }
  const { publication } = entry;
  const status = stageStatus(publication);
  if (status === "loading") {
    return {
      status,
      message: <StageWait label="Publishing this branch" />,
    };
  }
  if (status === "unavailable") {
    return {
      status,
      message:
        publication.state === "failed" ? (
          <FailedPublication
            publication={publication}
            onChoose={actions.onChoose}
          />
        ) : (
          <UnavailablePublication onChoose={actions.onChoose} />
        ),
    };
  }
  return readyView(
    access,
    input.catalogue,
    publication.catalogueUrl ?? "",
    actions,
  );
}
