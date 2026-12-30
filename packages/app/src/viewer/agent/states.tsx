import { AgentFailure } from "@mokly/ui/agent-log";
import { AgentTabState } from "@mokly/ui/agent-tab";

import type { ApiError } from "../../api/errors";
import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { CheckoutUpgrade } from "../../components/checkout-upgrade";
import type { CheckoutStart } from "../../components/checkout-upgrade";
import { ErrorDetails } from "../../components/error-details";
import { Icon, iconSize } from "../../components/icons";
import { Pending } from "../../components/page-parts";
import { GlyphPlaceholder } from "../../components/placeholders";
import { threadCopy } from "../threads/copy";

import { agentCopy, noticeCopy } from "./copy";

/**
 * The states that the tab's body shows where it holds no log: a read that
 * runs or failed, the Team card of a private project on Free, a reviewer's
 * branch without sessions, a stage of no thread, and a draft's empty session.
 */

/**
 * A read of the tab that runs: the state part in its placeholder form, with
 * the glyph tile's placeholder and the read's name as its title, inside the
 * waiting region's form that draws no box, so the part centres itself in the
 * body as the tab's other states do. The part takes the name as its own
 * text, so the region names the read once.
 */
export function TabWait() {
  return (
    <Pending label={noticeCopy.reading} labelMode="part-text" passThrough>
      {(name) => <AgentTabState glyph={<GlyphPlaceholder />} title={name} />}
    </Pending>
  );
}

/**
 * A read of the tab that failed, announced as an alert, with one Try again
 * and the reference Mokly answered with, centred in the body where the
 * state part of its wait stood. `fo-agent-tab-failure` of the shared
 * `agents-waits.css` centres it.
 */
export function TabError({
  error,
  onRetry,
}: {
  error: ApiError;
  onRetry: () => void;
}) {
  return (
    <div className="fo-agent-tab-failure">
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
    </div>
  );
}

/**
 * A private project on Free, where no branch starts: the Team card, with an
 * owner's Upgrade, which starts Stripe's Checkout from this page, or the
 * sentence that asks an owner.
 */
export function TeamCard({
  owner,
  checkout,
}: {
  owner: boolean;
  /** The workspace whose Checkout the owner's Upgrade starts, and the page. */
  checkout: CheckoutStart;
}) {
  return (
    <AgentTabState
      glyph={<Icon name="private" size={iconSize.state} />}
      title={noticeCopy.plan.title}
      detail={owner ? undefined : noticeCopy.plan.askOwner}
      action={
        owner && (
          <CheckoutUpgrade
            checkout={checkout}
            tone="primary"
            size="md"
            testID="agent-plan-upgrade"
          />
        )
      }
    />
  );
}

/** A reviewer's tab on a branch with no sessions. */
export function NoSessions() {
  return (
    <AgentTabState
      glyph={<AgentIcon name="agent" size={iconSize.state} />}
      title={agentCopy.noSessions}
    />
  );
}

/**
 * The tab of a stage of no thread, such as the default branch's: New thread is
 * its one way on.
 */
export function NewThreadState({ onNewThread }: { onNewThread: () => void }) {
  return (
    <AgentTabState
      glyph={<AgentIcon name="agent" size={iconSize.state} />}
      title={threadCopy.onMain}
      action={
        <Action
          label={threadCopy.add}
          tone="primary"
          size="md"
          hasPopup="dialog"
          onPress={onNewThread}
          testID="agent-new-thread"
        />
      }
    />
  );
}

/**
 * A draft's empty session: on an agent branch, with the line that says where
 * Claude works, and on a branch with no sessions, its title alone.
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
