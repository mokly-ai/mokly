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
 * The Agent tab on a branch with no sessions, such as the default branch:
 * the tab has no tab row and no branch line. On the default branch, a
 * member writes the first message of a new branch from it. On another
 * branch, the first message starts Claude on that branch. A reviewer reads
 * that it has none, and a private project on Free shows the Team card.
 */

/**
 * The draft on a branch with no sessions: an empty session, and the
 * composer, whose Send waits disabled for a message. On the default branch,
 * the line over it says that its first message starts a new branch from
 * that branch. On another branch, with `onBranch`, no line stands over the
 * composer, because Claude works on the shown branch. A notice, such as the
 * sign-in notice, takes the place of the line and the composer.
 */
export function BranchDraftPanel({
  viewport,
  branch,
  onBranch = false,
  message,
  notice,
  sheet,
}: {
  viewport: Viewport;
  /** The shown branch, which the new branch starts from or Claude works on. */
  branch: string;
  /** Whether Claude works on the shown branch, rather than a new branch. */
  onBranch?: boolean;
  /** The message that the reader typed, which enables Send. */
  message?: string;
  /** A notice in the place of the line and the composer. */
  notice?: StopNotice;
  /** Whether a phone's sheet is open on the tab, as by default, or closed. */
  sheet?: "open" | "closed";
}) {
  return (
    <AgentPanel
      viewport={viewport}
      {...(sheet === undefined ? {} : { sheet })}
      under={
        notice === undefined
          ? {
              kind: "composer",
              ...(onBranch ? {} : { startsFrom: branch }),
              composer: { sendFollowsText: true, value: message },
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
