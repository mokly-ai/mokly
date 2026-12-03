import type { Viewport } from "@mokly/mokly";

import {
  agentCopy,
  refusalCopy,
  session,
} from "../../../fixtures/agent-session";
import { creditCopy } from "../../../fixtures/agent-usage";
import { billing, failureReference } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Action, Pending } from "../page-parts";

import { AgentComposer } from "./agent-composer";
import { AgentBlock } from "./agent-notices";
import { AgentPanel, AgentStateBody } from "./agent-panel";
import { FinishedPanel, SessionPanel, statuses } from "./agent-session-panels";
import { FinishedTurn, StartedNote } from "./agent-turns";

/** The step of the start that runs: the sandbox, or the install in it. */
type StartStep = "starting" | "installing";

/**
 * The start's three steps, with the one that runs named as the wait: the
 * session, its dependencies and its screens. The steps before it are done,
 * and the ones after it wait their turn.
 */
function StartProgress({ step }: { step: StartStep }) {
  const copy = agentCopy.progress;
  const installing = step === "installing";
  return (
    <Pending label={installing ? copy.installing : copy.starting}>
      {(name) => (
        <ol className="fo-agent-progress">
          <li data-step={installing ? "done" : "running"}>
            <AgentGlyph name={installing ? "done" : "running"} />
            {installing ? copy.start : name}
          </li>
          <li data-step={installing ? "running" : "next"}>
            <AgentGlyph name={installing ? "running" : "next"} />
            {installing ? name : copy.install}
          </li>
          <li data-step="next">
            <AgentGlyph name="next" />
            {copy.open}
          </li>
        </ol>
      )}
    </Pending>
  );
}

/**
 * A session that starts: the steps of its start, with the composer waiting
 * until the session can take a message, and End session, which stops the
 * start. The stage keeps the publication until the session's screens open.
 */
export function StartingPanel({
  viewport,
  step,
}: {
  viewport: Viewport;
  step: StartStep;
}) {
  return (
    <AgentPanel
      viewport={viewport}
      title={session.agent}
      status={statuses.starting}
      footer={<AgentComposer waiting />}
      end
    >
      <AgentStateBody>
        <StartProgress step={step} />
      </AgentStateBody>
    </AgentPanel>
  );
}

/**
 * A session whose sandbox was lost: its log stays, and in the composer's
 * place the notice says that its unpublished changes went with it, with the
 * way to start again. The session already stopped, so it offers no End.
 */
export function LostPanel({ viewport }: { viewport: Viewport }) {
  return (
    <SessionPanel
      viewport={viewport}
      status={statuses.stopped}
      end={false}
      log={
        <>
          <StartedNote />
          <FinishedTurn />
        </>
      }
      footer={
        <AgentBlock
          title={agentCopy.lost.title}
          detail={agentCopy.lost.detail}
          reference={failureReference}
          action={
            <Action
              instance="agent-start-again"
              label={agentCopy.lost.action}
              tone="primary"
              size="sm"
            />
          }
        />
      }
    />
  );
}

/**
 * The notice that takes the composer's place when no login can run the next
 * turn, with the way to connect one: its line says which Mokly credits are
 * spent. `billing` adds an owner's way to Billing at the pool, where the
 * owner raises the overage limit.
 */
function NoLoginBlock({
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
              label={refusalCopy.plan.action}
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
 * A ready session with no login to run its next turn on: no login of the
 * member's own, none of the workspace's, and the trial credit used. The
 * notice takes the composer's place, with the way to connect one.
 */
export function NoLoginPanel({ viewport }: { viewport: Viewport }) {
  return (
    <SessionPanel
      viewport={viewport}
      log={<StartedNote />}
      footer={<NoLoginBlock detail={agentCopy.noLogin.detail} />}
    />
  );
}

/**
 * A Team workspace whose Mokly credits and overage limit are both spent,
 * after a turn: the next turn has no login to run on, so the same notice
 * takes the composer's place, and its line says that the limit is reached.
 * An owner also gets Open billing, and everyone else Connect Claude alone.
 * Its change stays, so Publish stays.
 */
export function LimitPanel({
  viewport,
  owner = true,
}: {
  viewport: Viewport;
  /** Whether the starter is an owner, who sets the overage limit. */
  owner?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      footer={<NoLoginBlock detail={creditCopy.limit} billing={owner} />}
    />
  );
}

/**
 * A Free workspace that used its session minutes for the month: the session
 * pauses, and the notice in the composer's place says when sessions resume.
 * An owner gets the way to Team, and every other member reads the sentence
 * that asks an owner, as a plan refusal does. Its change stays, so Publish
 * stays.
 */
export function SpentPanel({
  viewport,
  owner = true,
}: {
  viewport: Viewport;
  /** Whether the starter is an owner, who can upgrade the workspace. */
  owner?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      footer={
        <AgentBlock
          title={creditCopy.spent.title}
          {...(owner
            ? {
                detail: creditCopy.spent.detail,
                action: (
                  <Action
                    instance="agent-upgrade"
                    label={creditCopy.spent.action}
                    to="product/settings/billing/empty"
                    tone="primary"
                    size="sm"
                  />
                ),
              }
            : {
                detail: creditCopy.spent.detail + " " + billing.copy.askOwner,
              })}
        />
      }
    />
  );
}
