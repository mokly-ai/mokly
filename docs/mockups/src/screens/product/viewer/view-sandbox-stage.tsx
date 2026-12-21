import { AgentStartSteps } from "@mokly/ui/agent-start-steps";
import "@mokly/ui/styles.css";

import { viewSandboxCopy } from "../../../fixtures/view-sandbox";
import { AgentGlyph } from "../agent-icons";
import { Action, StateMessage } from "../page-parts";

import { StageCard } from "./stage-card";

/**
 * The stage of a reference with no ready publication. A project reader's
 * stage starts the reference's view sandbox and shows its setup steps until
 * serve is ready, then the live screens. A refused or failed start shows one
 * card with its way on. Where no view sandbox can run, the stage reads one
 * line.
 */

/** The package's glyph of each state of a setup step. */
const stepGlyphs = {
  done: <AgentGlyph name="done" size={13} />,
  running: <AgentGlyph name="running" size={14} />,
  waiting: <AgentGlyph name="next" size={13} />,
};

/**
 * The view sandbox starts: Opening live screens over its setup steps, done
 * up to the one that runs and waiting after it.
 */
export function StageViewStarting({ running }: { running: number }) {
  return (
    <StageCard>
      <AgentStartSteps
        title={viewSandboxCopy.starting}
        glyphs={stepGlyphs}
        steps={viewSandboxCopy.steps.map((label, index) => ({
          label,
          state:
            index < running
              ? "done"
              : index === running
                ? "running"
                : "waiting",
        }))}
      />
    </StageCard>
  );
}

/** The one way on of a failed or refused start: the start again. */
function TryAgain({ instance }: { instance: string }) {
  return (
    <Action
      instance={instance}
      label={viewSandboxCopy.retry}
      to="product/viewer/standalone/live/starting"
      tone="primary"
      size="md"
      icon="retry"
    />
  );
}

/** The sandbox ended before serve was ready, so Try again starts it again. */
export function StageViewFailed() {
  return (
    <StageCard>
      <StateMessage
        title={viewSandboxCopy.failed}
        error
        action={<TryAgain instance="stage-view-failed-retry" />}
      />
    </StageCard>
  );
}

/**
 * The start was refused because Mokly cannot reach the project's repository
 * through the GitHub App.
 */
export function StageViewRepository() {
  return (
    <StageCard>
      <StateMessage
        title={viewSandboxCopy.repository.title}
        icon="github"
        action={<TryAgain instance="stage-view-repository-retry" />}
      >
        {viewSandboxCopy.repository.detail}
      </StateMessage>
    </StageCard>
  );
}

/**
 * The start was refused because the workspace's session minutes are spent:
 * when the live screens can start again, the minutes that the workspace used,
 * and an owner's way to Billing, where Upgrade to Team waits.
 */
export function StageViewMinutes() {
  const { minutes } = viewSandboxCopy;
  return (
    <StageCard>
      <StateMessage
        title={minutes.title}
        icon="pending"
        action={
          <Action
            instance="stage-view-minutes-upgrade"
            label={minutes.action}
            to="product/settings/billing/empty"
            tone="primary"
            size="md"
          />
        }
      >
        {minutes.detail}
      </StateMessage>
    </StageCard>
  );
}

/**
 * A reference with no ready publication where no view sandbox can run, such
 * as in a deployment without branch sandboxes: one line. The pill still
 * opens the switcher.
 */
export function StageNothingToShow({
  reference,
}: {
  reference: "branch" | "pullRequest";
}) {
  return (
    <StageCard>
      <StateMessage title={viewSandboxCopy.nothing} icon={reference} />
    </StageCard>
  );
}
