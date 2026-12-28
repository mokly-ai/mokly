import type { ReactNode } from "react";

import { AgentAside, AgentLine, AgentRefusal } from "@mokly/ui/agent-notices";
import type { AgentNoticeFrame } from "@mokly/ui/agent-notices";

import { ContentList } from "../../../entries/content/content-list.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import type { LoginScope } from "../../../fixtures/agent-logins";
import { runningBranches } from "../../../fixtures/agent-session";
import { creditCopy } from "../../../fixtures/agent-usage";
import { failureReference } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Icon } from "../icons";
import { Action } from "../page-parts";

/**
 * The lines under the log of the Agent tab, in the package's line and aside
 * frames, with the registered controls in their slots, and the refusal at
 * the workspace's limit around the composer: the credit line, the line of a
 * skipped login and the line that names a session's starter.
 * `agent-stop-notices.tsx` draws the notices that stop the next message.
 */

/**
 * The credit lines over the composer: Team's credits in use, low, past their
 * pool and used up, and on Free the member's own trial credit.
 */
export type CreditLine = "inUse" | "low" | "overage" | "usedUp" | "trial";

/** The credit lines in the warning ink. */
const warningLines: readonly CreditLine[] = ["low", "overage", "usedUp"];

/**
 * One quiet line over the composer while turns run on Mokly credits: what
 * is left until the period renews, and the same line in the warning ink once
 * the credits run low, the workspace runs on overage or its credits and
 * overage room are used up. A turn on the member's own login, or on the
 * workspace's, draws no line.
 */
export function CreditNotice({ line }: { line: CreditLine }) {
  return (
    <AgentLine
      glyph={<AgentGlyph name="credits" size={14} />}
      {...(warningLines.includes(line) ? { tone: "warning" } : {})}
    >
      {creditCopy[line]}
    </AgentLine>
  );
}

/**
 * One quiet line over the composer while the operator pauses agent
 * messages, with the warning ink on its glyph and no action. Send is off,
 * and a turn that runs still finishes.
 */
export function PausedNotice({ frame }: { frame?: AgentNoticeFrame }) {
  return (
    <AgentLine
      frame={frame}
      glyph={<Icon name="problem" size={14} />}
      tone="warning"
    >
      {agentCopy.paused}
    </AgentLine>
  );
}

/** The drawing of the starter's refused login in his pane, which Replace opens. */
const refusedPane = "app/settings/agents/refused";

/**
 * One quiet line over the composer, and over the credit line where the turn
 * ran on Mokly credits, after a turn that skipped a refused login: the
 * starter's own, or the workspace's. It names that login, with the warning
 * ink on its glyph, as a low pool's credit line does. Replace ends the line
 * of the starter's own login, which the starter can always replace. The
 * workspace's line has none: owners and admins replace that login in the
 * workspace's Agents pane, which shows the mark. A credit line under it
 * joins it as one group over the composer.
 */
export function SkippedLoginNotice({ login }: { login: LoginScope }) {
  const copy = agentCopy.skipped;
  return (
    <AgentLine
      glyph={<Icon name="problem" size={14} />}
      tone="warning"
      {...(login === "personal"
        ? {
            action: (
              <Action
                instance="agent-replace-login"
                label={copy.action}
                to={refusedPane}
                tone="quiet"
                size="sm"
              />
            ),
          }
        : {})}
    >
      {copy.login[login]}
    </AgentLine>
  );
}

/**
 * The refusal of a message at the workspace's limit, while both of its
 * running branch sandboxes run turns, by the Write failure rule: the
 * composer's Send made the write, so the refusal stands around the
 * composer, through the registered write-failure fragment, with the cause
 * directly above the composer, announced as an alert, and Details with the
 * request reference beneath it. One row for each running branch that the
 * reader can read, with its start branch and the session whose turn runs,
 * stands above the fragment, so that nothing parts the cause from the
 * composer, in the package's refusal frame. The composer keeps the message,
 * and its send control reads Try again, because the same send passes once a
 * turn ends. The Agent tab and the New thread box share this drawing:
 * `composer` is the composer that sent the message, the tab's under its log,
 * or the dialog's field and foot, whose start the limit refuses, in the
 * dialog's plain `frame`.
 */
export function LimitRefusal({
  composer,
  frame = "panel",
}: {
  composer: ReactNode;
  frame?: AgentNoticeFrame;
}) {
  const copy = agentCopy.limit;
  return (
    <AgentRefusal
      frame={frame}
      rows={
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
      }
    >
      <div className="fo-agent-send-failure">
        <WriteFailure
          moklyInstance="agent-limit-failure"
          cause={copy.cause}
          reference={failureReference}
          control={composer}
        />
      </div>
    </AgentRefusal>
  );
}

/**
 * The line in the composer's place of a reader who does not run the shown
 * session: only its starter sends its messages and stops its turns.
 */
export function RunsLine({ starter }: { starter: string }) {
  return <AgentAside>{agentCopy.runs(starter)}</AgentAside>;
}
