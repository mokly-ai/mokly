import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-copy";
import { keptMessage } from "../../../fixtures/agent-session";
import { creditCopy } from "../../../fixtures/agent-usage";
import { billing } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { FinishedPanel } from "./agent-branch-panel";
import { AgentNote } from "./agent-log";
import {
  AgentBlock,
  LimitNotice,
  NoLoginBlock,
  SignInBlock,
} from "./agent-notices";

/**
 * The Agent tab of Cal's agent branch after its first turn, where something
 * stands between the reader and the next turn: a refusal at the
 * workspace's limit, a lost sandbox, no login, a GitHub token that Mokly
 * cannot use, and spent credits or minutes.
 */

/**
 * Cal sent a message while the workspace's two running sandboxes both ran
 * turns: the refusal over the composer, which keeps his message for the
 * next send.
 */
export function LimitPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      notice={<LimitNotice />}
      composer={{ value: keptMessage }}
    />
  );
}

/**
 * The branch's sandbox was lost: the log says that the edits that were not
 * pushed went with it, and the composer is ready, because the next message
 * starts a new sandbox from the branch as pushed.
 */
export function LostPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      after={<AgentNote>{agentCopy.lost}</AgentNote>}
    />
  );
}

/**
 * No login can run the next turn: no login of Cal's own, none of the
 * workspace's, and his trial credit is used. The notice takes the
 * composer's place, with the way to connect one.
 */
export function NoLoginPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      footer={<NoLoginBlock detail={agentCopy.noLogin.detail} />}
    />
  );
}

/**
 * Mokly holds no GitHub token of Cal's that a turn can use: the notice in
 * the composer's place asks him to sign in with GitHub again.
 */
export function SignInPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      footer={<SignInBlock />}
    />
  );
}

/**
 * A Team workspace whose Mokly credits and overage limit are both spent:
 * the next turn has no login to run on, so the notice takes the composer's
 * place, and its line says until when. An owner also gets Open billing, and
 * everyone else Connect Claude alone.
 */
export function CreditLimitPanel({
  viewport,
  screen,
  owner = true,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether the starter is an owner, who sets the overage limit. */
  owner?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      shown={owner ? "wider" : "dark"}
      footer={<NoLoginBlock detail={creditCopy.limit} billing={owner} />}
    />
  );
}

/**
 * A Free workspace that used its session minutes for the month: the
 * sandbox pauses, and the notice in the composer's place says when sessions
 * resume. An owner gets the way to Team, and every other member reads the
 * sentence that asks an owner, as a plan refusal does.
 */
export function SpentPanel({
  viewport,
  screen,
  owner = true,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether the starter is an owner, who can upgrade the workspace. */
  owner?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      shown={owner ? "wider" : "dark"}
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
