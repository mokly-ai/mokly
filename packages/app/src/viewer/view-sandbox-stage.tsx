import { AgentStartSteps } from "@mokly/ui/agent-start-steps";

import type { Project } from "../api/types";
import { Action } from "../components/action";
import { AgentIcon } from "../components/agent-icons";
import { ErrorDetails } from "../components/error-details";
import { StateMessage } from "../components/page-parts";
import type { ViewSandbox } from "../data/view-sandboxes";

import { spentDay, spentWords } from "./agent/spent";
import type { Spent } from "./agent/state";
import { setupSteps } from "./setup-steps";
import { StageCard } from "./stage-card";
import type { ViewSandboxStage } from "./view-sandbox";
import { viewSandboxCopy } from "./view-sandbox-copy";

/**
 * The view sandbox starts: Opening live screens over its setup steps, done up
 * to the one that runs and waiting after it.
 */
export function StageViewStarting({
  sandbox,
  repository,
}: {
  sandbox?: ViewSandbox;
  repository: string;
}) {
  return (
    <StageCard>
      <AgentStartSteps
        title={viewSandboxCopy.starting}
        glyphs={{
          done: <AgentIcon name="done" size={13} />,
          running: <AgentIcon name="running" size={14} />,
          waiting: <AgentIcon name="next" size={13} />,
        }}
        steps={setupSteps(repository, sandbox?.sandbox.step)}
      />
    </StageCard>
  );
}

/** The one way on of a failed or refused start: the start again. */
function TryAgain({ onRetry }: { onRetry: () => void }) {
  return (
    <Action
      label={viewSandboxCopy.retry}
      tone="primary"
      size="md"
      icon="retry"
      onPress={onRetry}
      testID="view-sandbox-retry"
    />
  );
}

/**
 * The minutes refusal: when the live screens resume, the spent notice's line
 * of the minutes that the workspace used, and an owner's way to Billing.
 */
function StageViewMinutes({
  spent,
  owner,
  onOpenBilling,
}: {
  spent: Spent;
  owner: boolean;
  onOpenBilling: () => void;
}) {
  const words = spentWords(spent, owner);
  return (
    <StateMessage
      title={viewSandboxCopy.minutes(spentDay(spent))}
      icon="pending"
      action={
        words.action && (
          <Action
            label={words.action}
            tone="primary"
            size="md"
            onPress={onOpenBilling}
            testID="view-sandbox-billing"
          />
        )
      }
    >
      {words.detail}
    </StateMessage>
  );
}

/**
 * The card of a view sandbox that shows no live screens: its start's steps,
 * or one card for a refused or failed start, as
 * `viewer-chrome-live-stage.md` gives them.
 */
export function ViewSandboxCard({
  stage,
  project,
  owner,
  onRetry,
  onOpenBilling,
}: {
  stage: Exclude<ViewSandboxStage, { kind: "live" }>;
  project: Project;
  owner: boolean;
  onRetry: () => void;
  onOpenBilling: () => void;
}) {
  if (stage.kind === "starting") {
    return (
      <StageViewStarting
        sandbox={stage.sandbox}
        repository={project.repository}
      />
    );
  }
  return (
    <StageCard>
      {stage.kind === "minutes" ? (
        <StageViewMinutes
          spent={stage.spent}
          owner={owner}
          onOpenBilling={onOpenBilling}
        />
      ) : stage.kind === "repository" ? (
        <StateMessage
          title={viewSandboxCopy.repository.title}
          icon="github"
          action={<TryAgain onRetry={onRetry} />}
        >
          {viewSandboxCopy.repository.detail}
        </StateMessage>
      ) : (
        <StateMessage
          title={viewSandboxCopy.failed}
          error
          details={
            stage.error ? (
              <ErrorDetails reference={stage.error.requestId} />
            ) : undefined
          }
          action={<TryAgain onRetry={onRetry} />}
        />
      )}
    </StageCard>
  );
}

/**
 * A reader without member access, at a reference with no ready publication:
 * one line, with no action, because the pill opens the switcher.
 */
export function NothingToShow({ pullRequest }: { pullRequest: boolean }) {
  return (
    <StageCard>
      <StateMessage
        title={viewSandboxCopy.nothing}
        icon={pullRequest ? "pullRequest" : "branch"}
      />
    </StageCard>
  );
}
