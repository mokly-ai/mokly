import type { ReactNode } from "react";

import { ErrorDetails } from "../../../components/error-details";
import { ContentList } from "../../../entries/design/content-list.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import type { LoginScope } from "../../../fixtures/agent-logins";
import { runningBranches } from "../../../fixtures/agent-session";
import { creditCopy } from "../../../fixtures/agent-usage";
import { failureReference } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Icon } from "../icons";
import { Action } from "../page-parts";

import { AgentComposer } from "./agent-composer";

/**
 * The credit lines over the composer: Team's credits in use, low and past
 * their pool, and on Free the member's own trial credit.
 */
export type CreditLine = "inUse" | "low" | "overage" | "trial";

/**
 * One quiet line over the composer while turns run on Mokly credits: what
 * is left until the period renews, and the same line in the warning ink once
 * the credits run low or the workspace runs on overage. A turn on the
 * member's own login, or on the workspace's, draws no line.
 */
export function CreditNotice({ line }: { line: CreditLine }) {
  return (
    <p
      className="fo-agent-credits"
      data-tone={line === "low" || line === "overage" ? "warning" : undefined}
      role="status"
    >
      <AgentGlyph name="credits" size={14} />
      <span>{creditCopy[line]}</span>
    </p>
  );
}

/** The drawing of the starter's refused login in his pane, which Replace opens. */
const refusedPane = "product/settings/agents/refused";

/**
 * One quiet line over the composer, and over the credit line where the turn
 * ran on Mokly credits, after a turn that skipped a refused login: the
 * starter's own, or the workspace's. It names that login, with the warning
 * ink on its glyph, as a low pool's credit line does. Replace ends the line
 * of the starter's own login, which the starter can always replace. The
 * workspace's line has none: owners and admins replace that login in the
 * workspace's Agents pane, which shows the mark.
 */
export function SkippedLoginNotice({ login }: { login: LoginScope }) {
  const copy = agentCopy.skipped;
  const replace = login === "personal";
  return (
    <div
      className="fo-agent-skipped"
      data-tone="warning"
      data-action={replace ? "replace" : undefined}
      role="status"
    >
      <Icon name="problem" size={14} />
      <span>{copy.login[login]}</span>
      {replace && (
        <Action
          instance="agent-replace-login"
          label={copy.action}
          to={refusedPane}
          tone="quiet"
          size="sm"
        />
      )}
    </div>
  );
}

/**
 * A notice under the log, for what stops the next message: its title, one
 * line of why where the title does not say it, and the way on, or the rows
 * that it names.
 */
export function AgentBlock({
  title,
  detail,
  action,
  reference,
  children,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  /** The reference Mokly answered with, where a failure stopped the turn. */
  reference?: string;
  children?: ReactNode;
}) {
  return (
    <section className="fo-agent-block" role="status">
      <p className="fo-agent-block-title">{title}</p>
      {detail && <p className="fo-agent-block-detail">{detail}</p>}
      {children}
      {action && <div className="fo-agent-block-action">{action}</div>}
      <ErrorDetails reference={reference} />
    </section>
  );
}

/**
 * The refusal of a message at the workspace's limit, while both of its
 * running branch sandboxes run turns, by the Write failure rule: the
 * composer's Send made the write, so the refusal stands around the
 * composer, through the registered write-failure fragment. The cause stands
 * above, announced as an alert, then one row for each running branch that
 * the reader can read, with its start branch and the session whose turn
 * runs, which the cause counts. The composer keeps the message, and its
 * Send reads Try again, because the same send passes once a turn ends.
 * Details with the request reference stand beneath it.
 */
export function LimitRefusal({ message }: { message: string }) {
  const copy = agentCopy.limit;
  return (
    <div className="fo-agent-refusal">
      <WriteFailure
        moklyInstance="agent-limit-failure"
        cause={copy.cause}
        reference={failureReference}
        control={
          <>
            <ContentList
              moklyInstance="agent-running-branches"
              label={copy.rows}
              rows={runningBranches.map((branch) => ({
                id: branch.id,
                title: branch.name,
                detail: copy.from(branch.from) + " · " + branch.session,
                meta: agentCopy.working,
                status: "warning",
              }))}
            />
            <AgentComposer value={message} retry />
          </>
        }
      />
    </div>
  );
}

/**
 * The notice that takes the composer's place when no login can run the next
 * turn, with the way to connect one: its line says what is spent. `billing`
 * adds an owner's way to Billing at the pool, where the owner raises the
 * overage limit.
 */
export function NoLoginBlock({
  detail,
  billing = false,
}: {
  detail: string;
  billing?: boolean;
}) {
  return (
    <AgentBlock
      title={agentCopy.noLogin.title}
      detail={detail}
      action={
        <>
          <Action
            instance="agent-connect"
            label={agentCopy.noLogin.action}
            to="product/settings/agents"
            tone="primary"
            size="sm"
          />
          {billing && (
            <Action
              instance="agent-open-billing"
              label={agentCopy.plan.action}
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

/** The plans whose workspace can get no new sandbox time. */
export type SpentPlan = "free" | "team";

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
export function SpentBlock({
  plan,
  owner = true,
}: {
  plan: SpentPlan;
  /** Whether the reader is an owner, who can change the plan or the limit. */
  owner?: boolean;
}) {
  const { copy, to } = spentNotices[plan];
  return owner ? (
    <AgentBlock
      title={copy.title}
      detail={copy.detail}
      action={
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
    <AgentBlock title={copy.title} detail={copy.detail + " " + copy.askOwner} />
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
export function SignInBlock() {
  return (
    <AgentBlock
      title={agentCopy.github.title}
      action={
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
 * The line in the composer's place of a reader who does not run the shown
 * session: only its starter sends its messages and stops its turns.
 */
export function RunsLine({ starter }: { starter: string }) {
  return <p className="fo-agent-aside">{agentCopy.runs(starter)}</p>;
}
