import type { Viewport } from "@mokly/mokly";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { agentCopy } from "../../../fixtures/agent-copy";
import { billing } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { CheckoutUpgrade } from "../checkout-upgrade";
import { Icon, iconSize } from "../icons";

import { AgentPanel } from "./agent-panel";
import type { StopNotice } from "./agent-stop-notices";
import { viewerBilling } from "./billing-destinations";

/**
 * The Agent tab on a branch that Mokly did not make, such as the default
 * branch: it has no sessions, so the tab has no tab row and no branch line.
 * A member writes the first message of a new branch from it, a reviewer
 * reads that it has none, and a private project on Free shows the Team
 * card.
 */

/**
 * The draft on a branch that Mokly did not make: an empty session, and the
 * composer, whose Send waits disabled for a message, with the line that its
 * first message starts a new branch from the shown branch. A notice, such as the sign-in notice, takes the place
 * of both, because the line says what the composer's message does.
 */
export function BranchDraftPanel({
  viewport,
  branch,
  notice,
}: {
  viewport: Viewport;
  /** The shown branch, which the new branch starts from. */
  branch: string;
  /** A notice in the place of the line and the composer. */
  notice?: StopNotice;
}) {
  return (
    <AgentPanel
      viewport={viewport}
      under={
        notice === undefined
          ? {
              kind: "composer",
              startsFrom: branch,
              composer: { sendFollowsText: true },
            }
          : { kind: "notice", notice }
      }
    >
      <AgentTabState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={agentCopy.draft.title}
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
