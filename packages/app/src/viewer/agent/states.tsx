import { AgentFailure } from "@mokly/ui/agent-log";
import { AgentTabState } from "@mokly/ui/agent-tab";

import type { ApiError } from "../../api/errors";
import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ErrorDetails } from "../../components/error-details";
import { Icon, iconSize } from "../../components/icons";

import { agentCopy, noticeCopy } from "./copy";

/**
 * The states that the tab's body shows where it holds no log: a read that
 * runs or failed, the Team card of a private project on Free, a reviewer's
 * branch without sessions, and a draft's empty session.
 */

/** A read of the tab that runs, named by what it reads. */
export function TabWait({ label }: { label: string }) {
  return (
    <AgentTabState
      glyph={<AgentIcon name="running" size={iconSize.state} />}
      title={label}
    />
  );
}

/**
 * A read of the tab that failed, announced as an alert, with one Try again
 * and the reference Mokly answered with.
 */
export function TabError({
  error,
  onRetry,
}: {
  error: ApiError;
  onRetry: () => void;
}) {
  return (
    <AgentFailure
      title={noticeCopy.readFailed}
      action={
        <Action
          label={noticeCopy.retry}
          icon="retry"
          tone="secondary"
          size="sm"
          onPress={onRetry}
        />
      }
      details={<ErrorDetails reference={error.requestId} />}
    />
  );
}

/**
 * A private project on Free, where no branch starts: the Team card, with an
 * owner's way to Billing at the agent pool, or the sentence that asks an
 * owner.
 */
export function TeamCard({
  owner,
  onOpenBilling,
}: {
  owner: boolean;
  onOpenBilling: () => void;
}) {
  return (
    <AgentTabState
      glyph={<Icon name="private" size={iconSize.state} />}
      title={noticeCopy.plan.title}
      detail={owner ? undefined : noticeCopy.plan.askOwner}
      action={
        owner && (
          <Action
            label={noticeCopy.plan.action}
            tone="primary"
            size="md"
            onPress={onOpenBilling}
            testID="agent-team-billing"
          />
        )
      }
    />
  );
}

/** A reviewer's tab on a branch that Mokly did not make. */
export function NoSessions() {
  return (
    <AgentTabState
      glyph={<AgentIcon name="agent" size={iconSize.state} />}
      title={agentCopy.noSessions}
    />
  );
}

/**
 * A draft's empty session: on an agent branch, with the line that says where
 * Claude works, and on a branch that Mokly did not make, its title alone.
 */
export function DraftState({ branch }: { branch: string | undefined }) {
  return (
    <AgentTabState
      glyph={<AgentIcon name="agent" size={iconSize.state} />}
      title={agentCopy.draft.title}
      detail={branch === undefined ? undefined : agentCopy.draft.detail(branch)}
    />
  );
}
