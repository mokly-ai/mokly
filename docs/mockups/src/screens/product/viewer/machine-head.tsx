import { mockLink } from "@mokly/mokly";
import { AgentBranchLine } from "@mokly/ui/agent-branch-line";
import { AgentSessionTabs } from "@mokly/ui/agent-session-tabs";
import type { AgentSessionTab } from "@mokly/ui/agent-session-tabs";

import { agentCopy } from "../../../fixtures/agent-copy";
import { machineCopy, machineSessions } from "../../../fixtures/member-machine";
import type {
  MachineSessionKey,
  MemberMachine,
} from "../../../fixtures/member-machine";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { HistoryControl } from "./agent-history";
import { agentPath, starterReader } from "./agent-tabs";
import type { TabReader } from "./agent-tabs";

/**
 * The head of the Agent tab in the machine-place review: the session tab
 * row, and the lines under it that name the machine or its checkout.
 */

/**
 * One line of the tab's head in the frame of the package's branch line, with
 * no end part: a glyph, a word, a name in code type and what follows it.
 */
function HeadLine({
  glyph,
  lead,
  code,
  after,
}: {
  glyph: "machine" | "branch";
  lead: string;
  code: string;
  after?: string;
}) {
  return (
    <div className="mbk-agent-branch mbk-reset">
      <span className="mbk-agent-branch-from mbk-reset">
        <span aria-hidden="true" className="mbk-agent-glyph mbk-reset">
          <AgentGlyph name={glyph} size={14} />
        </span>
        <span className="mbk-agent-branch-name mbk-reset">
          {lead} <code className="mbk-agent-branch-code mbk-reset">{code}</code>
          {after}
        </span>
      </span>
    </div>
  );
}

/** The line that names the machine a session runs on and its member. */
export function MachineLine({ machine }: { machine: MemberMachine }) {
  return (
    <HeadLine
      glyph="machine"
      lead={machineCopy.runsOn}
      code={machine.label}
      after={" · " + machine.member}
    />
  );
}

/**
 * Option B's line of a machine's checkout: its branch with the branch's
 * commits, or the commit of a detached checkout.
 */
export function CheckoutLine({
  machine,
  commits,
}: {
  machine: MemberMachine;
  commits: number;
}) {
  const checkout = machine.checkout;
  return "branch" in checkout ? (
    <AgentBranchLine
      glyph={<AgentGlyph name="branch" size={14} />}
      from={machineCopy.on}
      branch={checkout.branch}
      commits={agentCopy.commits(commits)}
    />
  ) : (
    <HeadLine
      glyph="branch"
      lead={machineCopy.detachedAt}
      code={checkout.detachedAt}
    />
  );
}

/** One tab of the review's row: its session, and whether it runs on a machine. */
export interface MachineTab {
  session: MachineSessionKey;
  onMachine: boolean;
}

/**
 * The session tab row: each tab with the chat glyph, or the machine glyph
 * where option A mixes the sandbox's sessions with a machine's, the shown
 * tab's ×, + for a reader who can add a session, and the session history.
 */
export function MachineTabs({
  tabs,
  current,
  screen,
  reader = starterReader,
  marks = false,
}: {
  tabs: readonly MachineTab[];
  current: number;
  screen: string;
  reader?: TabReader;
  /** Whether a machine's tab draws the machine glyph. */
  marks?: boolean;
}) {
  const shown = tabs[current];
  const rows: AgentSessionTab[] = tabs.map((tab) => ({
    key: machineSessions[tab.session].id,
    title: machineSessions[tab.session].title,
    glyph: (
      <AgentGlyph
        name={marks && tab.onMachine ? "machine" : "chat"}
        size={14}
      />
    ),
    href: mockLink(screen),
  }));
  const title =
    shown === undefined ? undefined : machineSessions[shown.session];
  return (
    <AgentSessionTabs
      label={agentCopy.row}
      tabs={rows}
      current={title?.id ?? ""}
      close={
        title && (
          <Action
            instance={"machine-tab-close-" + title.id}
            label={agentCopy.close(title.title)}
            icon="close"
            iconOnly
            tone="quiet"
            size="sm"
          />
        )
      }
      end={
        <>
          {reader.canStart && (
            <Action
              instance="machine-new-session"
              label={agentCopy.newSession}
              icon="start"
              iconOnly
              tone="quiet"
              size="sm"
              to={agentPath + "/draft"}
            />
          )}
          <HistoryControl open={false} reader={reader} />
        </>
      }
    />
  );
}
