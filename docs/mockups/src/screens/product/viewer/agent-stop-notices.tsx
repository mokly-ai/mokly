import type { ReactNode } from "react";

import { AgentNotice } from "@mokly/ui/agent-notices";
import type { AgentNoticeFrame } from "@mokly/ui/agent-notices";

import { agentCopy } from "../../../fixtures/agent-copy";
import { creditCopy } from "../../../fixtures/agent-usage";
import { Action } from "../page-parts";

import { useSessionAgent } from "./agent-session-agent";

/**
 * The notices that stop the next message, in the package's notice frame,
 * with the registered controls in its slot of actions: under the log of the
 * Agent tab in place of the reader's composer, or in the New branch dialog
 * in place of its field.
 */

/**
 * A notice of what stops the next message: its title, one line of why
 * where the title does not say it, and the way on. Under the log it keeps
 * the panel's inset, and in the New branch dialog, `plain`, the dialog's.
 */
function Notice({
  title,
  detail,
  actions,
  frame,
}: {
  title: string;
  detail?: string;
  actions?: ReactNode;
  frame: AgentNoticeFrame;
}) {
  return (
    <AgentNotice
      title={title}
      frame={frame}
      {...(detail === undefined ? {} : { detail })}
      {...(actions === undefined ? {} : { actions })}
    />
  );
}

/** The plans whose workspace can get no new sandbox time. */
export type SpentPlan = "free" | "team";

/**
 * A notice that stops the next message, in place of the reader's composer:
 * the sign-in notice while Mokly holds no GitHub token of the reader's that
 * a turn can use, the spent notice while the workspace gets no new sandbox
 * time, and the no-login notice while no login can run the next turn, with
 * its line of what is spent of Mokly credits. A Codex session's notice has
 * no such line, because Mokly credits serve Claude alone. `owner` and
 * `billing` say whether the reader is an owner, who gets the way to Billing.
 */
export type StopNotice =
  | { kind: "sign-in" }
  | { kind: "spent"; plan: SpentPlan; owner?: boolean }
  | { kind: "no-login"; detail?: string; billing?: boolean };

/**
 * The notice that takes the composer's place when no login can run the next
 * turn, with the way to connect a login of the session's agent: its line, if
 * any, says what is spent. `billing` adds an owner's way to Billing at the
 * pool, where the owner raises the overage limit.
 */
function NoLoginNotice({
  detail,
  billing = false,
  frame,
}: {
  detail?: string;
  billing?: boolean;
  frame: AgentNoticeFrame;
}) {
  const agent = useSessionAgent();
  return (
    <Notice
      title={agentCopy.noLogin.title(agent)}
      frame={frame}
      {...(detail === undefined ? {} : { detail })}
      actions={
        <>
          <Action
            instance="agent-connect"
            label={agentCopy.noLogin.action(agent)}
            to="product/settings/agents"
            tone="primary"
            size="sm"
          />
          {billing && (
            <Action
              instance="agent-open-billing"
              label={creditCopy.teamSpent.action}
              to="product/settings/billing/overage/limit"
              tone="secondary"
              size="sm"
            />
          )}
        </>
      }
    />
  );
}

/**
 * The words of each plan's spent notice, and where its owner's one action
 * leads: on Free to Billing, where Upgrade to Team waits, and on Team to
 * Billing at the pool, at its limit, as the limit notice's Open billing
 * leads.
 */
const spentNotices = {
  free: { copy: creditCopy.spent, to: "product/settings/billing/empty" },
  team: {
    copy: creditCopy.teamSpent,
    to: "product/settings/billing/overage/limit",
  },
} as const satisfies Record<SpentPlan, { copy: object; to: string }>;

/**
 * The notice that takes the composer's place, or the message field's in the
 * New branch dialog, while the workspace gets no new sandbox time: when
 * sessions resume and the minutes that the workspace used. An owner gets
 * the one way on, in the primary tone, and every other starter reads the
 * sentence that asks an owner in its place.
 */
function SpentNotice({
  plan,
  owner = true,
  frame,
}: {
  plan: SpentPlan;
  /** Whether the reader is an owner, who can change the plan or the limit. */
  owner?: boolean;
  frame: AgentNoticeFrame;
}) {
  const { copy, to } = spentNotices[plan];
  return owner ? (
    <Notice
      title={copy.title}
      detail={copy.detail}
      frame={frame}
      actions={
        <Action
          instance={plan === "free" ? "agent-upgrade" : "agent-open-billing"}
          label={copy.action}
          to={to}
          tone="primary"
          size="sm"
        />
      }
    />
  ) : (
    <Notice
      title={copy.title}
      detail={copy.detail + " " + copy.askOwner}
      frame={frame}
    />
  );
}

/**
 * The notice that takes the composer's place when Mokly holds no GitHub
 * token of the member's that a turn can use, or can no longer refresh it:
 * its title says that the sign-in ended, and its one action, Sign in with
 * GitHub, is the way on. In another member's session it stands over the
 * line that names the starter, because the reader still adds sessions and
 * opens the pull request with that token.
 */
function SignInNotice({ frame }: { frame: AgentNoticeFrame }) {
  return (
    <Notice
      title={agentCopy.github.title}
      frame={frame}
      actions={
        <Action
          instance="agent-github-sign-in"
          label={agentCopy.github.action}
          to="product/account/sign-in"
          tone="primary"
          size="sm"
          icon="github"
        />
      }
    />
  );
}

/**
 * One notice that stops the next message, under the log with the panel's
 * inset, or `plain` in the New branch dialog, in place of its field.
 */
export function StopNoticeBlock({
  notice,
  frame = "panel",
}: {
  notice: StopNotice;
  frame?: AgentNoticeFrame;
}) {
  switch (notice.kind) {
    case "sign-in":
      return <SignInNotice frame={frame} />;
    case "spent":
      return (
        <SpentNotice
          plan={notice.plan}
          frame={frame}
          {...(notice.owner === undefined ? {} : { owner: notice.owner })}
        />
      );
    case "no-login":
      return (
        <NoLoginNotice
          frame={frame}
          {...(notice.detail === undefined ? {} : { detail: notice.detail })}
          {...(notice.billing === undefined ? {} : { billing: notice.billing })}
        />
      );
  }
}
