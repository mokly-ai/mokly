import type { Viewport } from "@mokly/mokly";
import { AgentNote } from "@mokly/ui/agent-log";

import { agentCopy } from "../../../fixtures/agent-copy";
import { keptMessage, sessions } from "../../../fixtures/agent-session";
import { creditCopy } from "../../../fixtures/agent-usage";

import { FinishedPanel } from "./agent-branch-panel";
import type { SpentPlan } from "./agent-stop-notices";
import { signInInPlace } from "./agent-under";

/**
 * The Agent tab of Cal's agent branch after its first turn, where something
 * stands between the reader and the next turn: a refusal at the
 * workspace's limit, a lost or removed sandbox, no login, a GitHub token that Mokly
 * cannot use, and spent credits or minutes.
 */

/**
 * Cal sent a message while the workspace's two running sandboxes both ran
 * turns: the refusal around the composer, which keeps his message for the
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
      under={{ kind: "limit", message: keptMessage }}
    />
  );
}

/** Why Mokly removed a paused sandbox. */
export type SandboxRemoval = keyof typeof agentCopy.removed;

/**
 * The branch's sandbox was lost, or Mokly removed it while it was paused:
 * the log says why and that the edits that were not pushed went with it,
 * and the composer is ready, because the next message starts a new sandbox
 * from the branch as pushed. After GitHub deleted the branch, the new
 * sandbox starts from the start branch, and the branch line offers no Open
 * pull request, because GitHub no longer has the branch.
 */
export function LostPanel({
  viewport,
  screen,
  removal,
}: {
  viewport: Viewport;
  screen: string;
  removal?: SandboxRemoval;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      pullRequest={removal === "branch-deleted" ? "none" : "offered"}
      after={
        <AgentNote>
          {removal === undefined ? agentCopy.lost : agentCopy.removed[removal]}
        </AgentNote>
      }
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
      under={{
        kind: "notice",
        notice: { kind: "no-login", detail: agentCopy.noLogin.detail },
      }}
    />
  );
}

/**
 * Mokly holds no GitHub token of Cal's that a turn can use: the notice asks
 * him to sign in with GitHub again, and the branch line offers no Open pull
 * request, which needs the same token. In his own session the notice takes
 * the composer's place. In Alex's session, which only Alex runs, it stands
 * over the line that names Alex, because Cal still adds sessions and opens
 * the pull request with that token.
 */
export function SignInPanel({
  viewport,
  screen,
  starter = true,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether Cal runs the shown session, or follows Alex's. */
  starter?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      pullRequest="none"
      {...(starter
        ? { under: signInInPlace }
        : {
            shown: "dark",
            under: {
              kind: "runs",
              starter: sessions.dark.starter,
              signIn: true,
            },
          })}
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
      under={{
        kind: "notice",
        notice: { kind: "no-login", detail: creditCopy.limit, billing: owner },
      }}
    />
  );
}

/**
 * A workspace that gets no new sandbox time: a Free workspace that used its
 * session minutes for the month, or a Team workspace that used them with no
 * overage room left. The sandbox pauses, and the notice in the composer's
 * place says when sessions resume. An owner gets the way on, to Team on
 * Free and to Billing at the pool on Team, and every other member reads the
 * sentence that asks an owner, as a plan refusal does.
 */
export function SpentPanel({
  viewport,
  screen,
  plan,
  owner = true,
}: {
  viewport: Viewport;
  screen: string;
  plan: SpentPlan;
  /** Whether the starter is an owner, who can change the plan or the limit. */
  owner?: boolean;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      shown={owner ? "wider" : "dark"}
      under={{ kind: "notice", notice: { kind: "spent", plan, owner } }}
    />
  );
}
