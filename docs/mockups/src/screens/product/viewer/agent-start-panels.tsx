import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { ContentList } from "../../../entries/design/content-list.mockup";
import { Segmented } from "../../../entries/design/segmented.mockup";
import {
  agentCopy,
  agentNames,
  otherSession,
  refusalCopy,
  runningSessions,
} from "../../../fixtures/agent-session";
import { billing } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Icon, iconSize } from "../icons";
import { Action } from "../page-parts";

import { AgentPanel, AgentStateBody } from "./agent-panel";
import { statuses } from "./agent-session-panels";

/**
 * The panel before a session: the start, and the starts that the plan or
 * the branch refuses. Each draws the State composition inside the panel,
 * under the panel's own heading.
 */
function PanelState({
  glyph,
  title,
  detail,
  action,
}: {
  glyph: ReactNode;
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <section className="fo-state">
      <span className="fo-state-glyph">{glyph}</span>
      <h3 className="fo-state-title">{title}</h3>
      {detail && <p className="fo-state-detail">{detail}</p>}
      {action && <div className="fo-state-action">{action}</div>}
    </section>
  );
}

/** The drawing that opens Alex's session for Cal to follow. */
const readerPath = "product/viewer/standalone/agent/reader";

/** The sessions that run on the branch, each a row that opens it to follow. */
function BranchSessions() {
  const copy = agentCopy.start;
  return (
    <section className="fo-agent-sessions">
      <h3 className="fo-group-label">{copy.sessions}</h3>
      <ContentList
        moklyInstance="agent-sessions"
        label={copy.sessions}
        rows={[
          {
            id: "alex",
            title: otherSession.starter + " · " + otherSession.agent,
            meta: statuses.working.label,
            status: "warning",
            to: readerPath,
          },
        ]}
      />
    </section>
  );
}

/**
 * A reviewer's panel. A reviewer reads and starts no session, so the panel
 * offers the sessions that run on the branch to follow.
 */
export function ReviewerPanel({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPanel viewport={viewport}>
      <AgentStateBody>
        <PanelState
          glyph={<AgentGlyph name="agent" size={iconSize.state} />}
          title={agentCopy.reviewer}
        />
        <BranchSessions />
      </AgentStateBody>
    </AgentPanel>
  );
}

/**
 * No session is open: the choice of agent and Start session, and the
 * sessions that other members run on the branch, each a row that opens it
 * to follow.
 */
export function NoSessionPanel({ viewport }: { viewport: Viewport }) {
  const copy = agentCopy.start;
  return (
    <AgentPanel viewport={viewport}>
      <AgentStateBody>
        <PanelState
          glyph={<AgentGlyph name="agent" size={iconSize.state} />}
          title={copy.title}
          action={
            <div className="fo-agent-start">
              <Segmented
                moklyInstance="agent-choice"
                label={copy.choice}
                value={agentNames[0]}
                options={agentNames.map((name) => ({
                  label: name,
                  value: name,
                }))}
              />
              <Action
                instance="agent-start"
                label={copy.action}
                tone="primary"
                size="md"
              />
            </div>
          }
        />
        <BranchSessions />
      </AgentStateBody>
    </AgentPanel>
  );
}

/**
 * A private project on Free, where no session starts: the Team card's
 * words, with an owner's way to Billing, or the sentence that asks an owner.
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
      <AgentStateBody>
        <PanelState
          glyph={<Icon name="private" size={iconSize.state} />}
          title={refusalCopy.plan.title}
          {...(owner
            ? {
                action: (
                  <Action
                    instance="agent-open-billing"
                    label={refusalCopy.plan.action}
                    to="product/settings/billing/empty"
                    tone="primary"
                    size="md"
                  />
                ),
              }
            : { detail: billing.copy.askOwner })}
        />
      </AgentStateBody>
    </AgentPanel>
  );
}

/**
 * The drawings that open each running session: Alex's session as Cal, an
 * owner, follows it, and Cal's own.
 */
const runningPaths = {
  alex: readerPath,
  cal: "product/viewer/standalone/agent/ready",
} as const satisfies Record<(typeof runningSessions)[number]["id"], string>;

/**
 * A start while the workspace runs its two sessions: the fact, the way on,
 * and the running sessions, each a row with its branch that opens it, where
 * its starter, an owner or an admin can end it.
 */
export function RunningLimitPanel({ viewport }: { viewport: Viewport }) {
  const copy = refusalCopy.running;
  return (
    <AgentPanel viewport={viewport}>
      <AgentStateBody>
        <PanelState
          glyph={<AgentGlyph name="agent" size={iconSize.state} />}
          title={copy.title}
          detail={copy.detail}
        />
        <section className="fo-agent-sessions">
          <h3 className="fo-group-label">{copy.sessions}</h3>
          <ContentList
            moklyInstance="agent-running-sessions"
            label={copy.sessions}
            rows={runningSessions.map((running) => ({
              id: running.id,
              title: running.starter + " · " + running.agent,
              detail: running.branch,
              meta: statuses[running.state].label,
              status: statuses[running.state].tone,
              to: runningPaths[running.id],
            }))}
          />
        </section>
      </AgentStateBody>
    </AgentPanel>
  );
}

/**
 * A pull request from a fork, where no session starts because the App
 * cannot write to the fork's branch: the fact, where sessions run, and the
 * switcher.
 */
export function ForkPanel({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPanel viewport={viewport}>
      <AgentStateBody>
        <PanelState
          glyph={<Icon name="pullRequest" size={iconSize.state} />}
          title={refusalCopy.fork.title}
          detail={refusalCopy.fork.detail}
          action={
            <Action
              instance="agent-choose-branch"
              label={refusalCopy.fork.action}
              to="product/viewer/switcher"
              tone="primary"
              size="md"
            />
          }
        />
      </AgentStateBody>
    </AgentPanel>
  );
}
