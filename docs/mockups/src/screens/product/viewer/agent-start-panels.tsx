import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-copy";
import { billing } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Icon, iconSize } from "../icons";
import { Action } from "../page-parts";

import { AgentComposer } from "./agent-composer";
import { AgentPanel, PanelState } from "./agent-panel";

/**
 * The Agent tab on a branch that Mokly did not make, such as the default
 * branch: it has no sessions, so the tab has no tab row and no branch line.
 * A member writes the first message of a new branch from it, a reviewer
 * reads that it has none, and a private project on Free shows the Team
 * card.
 */

/**
 * The draft on a branch that Mokly did not make: an empty session, and the
 * composer with the line that its first message starts a new branch from
 * the shown branch. A notice, such as the sign-in notice, takes the place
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
  notice?: ReactNode;
}) {
  return (
    <AgentPanel
      viewport={viewport}
      expanded={notice !== undefined}
      footer={
        notice ?? (
          <>
            <p className="fo-agent-starts">{agentCopy.startsFrom(branch)}</p>
            <AgentComposer />
          </>
        )
      }
    >
      <PanelState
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
    <AgentPanel viewport={viewport}>
      <PanelState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={agentCopy.noSessions}
      />
    </AgentPanel>
  );
}

/**
 * A private project on Free, where no branch starts: the Team card's words,
 * with an owner's way to Billing, or the sentence that asks an owner.
 */
export function PlanPanel({
  viewport,
  owner,
}: {
  viewport: Viewport;
  owner: boolean;
}) {
  return (
    <AgentPanel viewport={viewport}>
      <PanelState
        glyph={<Icon name="private" size={iconSize.state} />}
        title={agentCopy.plan.title}
        {...(owner
          ? {
              action: (
                <Action
                  instance="agent-open-billing"
                  label={agentCopy.plan.action}
                  to="product/settings/billing/empty"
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
