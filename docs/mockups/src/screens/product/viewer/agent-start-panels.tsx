import type { Viewport } from "@mokly/mokly";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { agentCopy } from "../../../fixtures/agent-copy";
import { billing } from "../../../fixtures/product-states";
import { newThreadPath, threadCopy } from "../../../fixtures/threads";
import { AgentGlyph } from "../agent-icons";
import { CheckoutUpgrade } from "../checkout-upgrade";
import { Icon, iconSize } from "../icons";
import { Action } from "../page-parts";

import { AgentPanel } from "./agent-panel";
import { viewerBilling } from "./billing-destinations";

/**
 * The Agent tab on a branch with no sessions, such as the default branch:
 * the tab has no tab row and no branch line. The default branch is no
 * thread, so a member starts a new thread from it. On another branch, the
 * first message starts Claude on that branch. A reviewer reads
 * that it has none, and a private project on Free shows the Team card.
 */

/**
 * The draft on a branch with no sessions, which is not the default branch: an
 * empty session, and the composer, whose Send waits disabled for a message.
 * Claude works on the shown branch.
 */
export function BranchDraftPanel({
  viewport,
  message,
  sheet,
}: {
  viewport: Viewport;
  /** The message that the reader typed, which enables Send. */
  message?: string;
  /** Whether a phone's sheet is open on the tab, as by default, or closed. */
  sheet?: "open" | "closed";
}) {
  return (
    <AgentPanel
      viewport={viewport}
      {...(sheet === undefined ? {} : { sheet })}
      under={{
        kind: "composer",
        composer: { sendFollowsText: true, value: message },
      }}
    >
      <AgentTabState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={agentCopy.draft.title}
      />
    </AgentPanel>
  );
}

/**
 * The Agent tab on the default branch, which holds no session: New thread is
 * its one way on.
 */
export function MainBranchPanel({
  viewport,
  sheet,
}: {
  viewport: Viewport;
  sheet?: "open" | "closed";
}) {
  return (
    <AgentPanel
      viewport={viewport}
      under={{ kind: "none" }}
      {...(sheet === undefined ? {} : { sheet })}
    >
      <AgentTabState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={threadCopy.onMain}
        action={
          <Action
            instance="agent-new-thread"
            label={threadCopy.add}
            tone="primary"
            size="md"
            to={newThreadPath}
          />
        }
      />
    </AgentPanel>
  );
}

/**
 * A reviewer's tab on a branch that Mokly did not make: the empty state, and
 * no composer, because a reviewer starts nothing.
 */
export function ReviewerBranchPanel({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPanel viewport={viewport} under={{ kind: "none" }}>
      <AgentTabState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={agentCopy.noSessions}
      />
    </AgentPanel>
  );
}

/**
 * A private project on Free, where no branch starts: the Team card's words,
 * with an owner's Upgrade, which starts Stripe's Checkout from this page and
 * leads to the Checkout landing over it, or the sentence that asks an owner.
 */
export function PlanPanel({
  viewport,
  owner,
}: {
  viewport: Viewport;
  owner: boolean;
}) {
  return (
    <AgentPanel viewport={viewport} under={{ kind: "none" }}>
      <AgentTabState
        glyph={<Icon name="private" size={iconSize.state} />}
        title={agentCopy.plan.title}
        {...(owner
          ? {
              action: (
                <CheckoutUpgrade
                  instance="agent-plan-upgrade"
                  landing={viewerBilling("agent")}
                  tone="primary"
                  size="md"
                />
              ),
            }
          : { detail: billing.copy.askOwner })}
      />
    </AgentPanel>
  );
}
