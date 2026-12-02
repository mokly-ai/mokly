import { ErrorDetails } from "../../../components/error-details";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { installationPage, publishCopy } from "../../../fixtures/agent-session";
import { failureReference } from "../../../fixtures/product-states";
import { Action, ExternalLink } from "../page-parts";

import { ControlWithGuide } from "./control-guide";

/**
 * What the panel's foot shows. `ready` offers Publish to the session's
 * branch, and `busy` holds it while its write runs; `pullRequest` says that
 * the branch takes changes through a pull request, as on the default branch.
 * Each refusal names its cause above the way on: an update after the branch
 * moved, a pull request where branch protection refused the commit, and
 * Publish again once the App may write.
 */
export type PublishState =
  | { kind: "ready" | "busy"; branch: string; pullRequest?: boolean }
  | { kind: "moved" | "protected" }
  | { kind: "permission"; branch: string };

/** The Publish control at rest or while its write runs. */
function PublishControl({
  branch,
  busy = false,
}: {
  branch: string;
  busy?: boolean;
}) {
  return (
    <Action
      instance="agent-publish"
      label={busy ? publishCopy.working : publishCopy.action(branch)}
      busy={busy ? publishCopy.busy : undefined}
      tone="primary"
      size="md"
      block
      singleLine
    />
  );
}

/**
 * A Publish that GitHub or the branch refused, where the way on is another
 * control than Publish: the cause, the control, and the reference.
 */
function Refusal({
  cause,
  action,
  instance,
}: {
  cause: string;
  action: string;
  instance: string;
}) {
  return (
    <div className="fo-agent-refusal">
      <p className="fo-copy" role="alert">
        {cause}
      </p>
      <Action
        instance={instance}
        label={action}
        tone="primary"
        size="md"
        block
      />
      <ErrorDetails reference={failureReference} />
    </div>
  );
}

/** The panel's foot: Publish, its write, or what refused it. */
export function AgentPublish({ state }: { state: PublishState }) {
  switch (state.kind) {
    case "ready":
    case "busy":
      return (
        <div className="fo-agent-foot">
          <PublishControl branch={state.branch} busy={state.kind === "busy"} />
          {state.pullRequest && (
            <p className="fo-agent-foot-note">{publishCopy.opensPullRequest}</p>
          )}
        </div>
      );
    case "moved":
      return (
        <div className="fo-agent-foot">
          <Refusal
            instance="agent-update-session"
            cause={publishCopy.moved.cause}
            action={publishCopy.moved.action}
          />
        </div>
      );
    case "protected":
      return (
        <div className="fo-agent-foot">
          <Refusal
            instance="agent-open-pull-request"
            cause={publishCopy.protected.cause}
            action={publishCopy.protected.action}
          />
        </div>
      );
    case "permission":
      return (
        <div className="fo-agent-foot">
          <WriteFailure
            moklyInstance="agent-publish-failure"
            cause={publishCopy.permission.cause}
            reference={failureReference}
            control={
              <ControlWithGuide
                control={<PublishControl branch={state.branch} />}
                guide={
                  <ExternalLink
                    to={installationPage}
                    label={publishCopy.permission.guide}
                  />
                }
              />
            }
          />
        </div>
      );
  }
}
