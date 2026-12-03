import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import { StatusDot } from "../../../entries/design/status-dot.mockup";
import { agentCopy } from "../../../fixtures/agent-session";
import { currentScreen } from "../../../fixtures/viewer-catalogue";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { closedSheet, RightPanel } from "./published-panel";

/** The session's state beside the agent's name, with its status dot. */
export interface AgentStatus {
  label: string;
  tone: "neutral" | "success" | "warning";
}

/**
 * The right panel's sheet on a phone while the Agent tab shows: open at its
 * compact height, so a strip of the stage stays visible above it while the
 * session changes the screens, or at its expanded height, where a notice or
 * a refusal under the log needs the room.
 */
function openSheet(expanded: boolean): FloatingPanelSheet {
  return {
    expanded,
    onClose: staticNoop,
    onExpandedChange: staticNoop,
    open: true,
  };
}

/** The tab's head: the agent's mark and name, and the session's state. */
function AgentHead({ title, status }: { title: string; status?: AgentStatus }) {
  return (
    <div className="fo-agent-identity">
      <span className="fo-agent-mark">
        <AgentGlyph name="agent" size={14} />
      </span>
      <h2 className="fo-agent-title">{title}</h2>
      {status && (
        <span className="fo-agent-status">
          <StatusDot moklyInstance="agent-status" tone={status.tone} />
          {status.label}
        </span>
      )}
    </div>
  );
}

/**
 * The session's log: a region that a keyboard reader can scroll, which
 * shows its newest entries at its foot, as a conversation does, while its
 * entries keep their order for assistive technology.
 */
export function AgentLog({ children }: { children: ReactNode }) {
  return (
    <div
      className="fo-agent-log"
      role="region"
      aria-label="Conversation"
      tabIndex={0}
    >
      <div className="fo-agent-entries">{children}</div>
    </div>
  );
}

/** The panel's body when it holds a state instead of a session's log. */
export function AgentStateBody({ children }: { children: ReactNode }) {
  return <div className="fo-agent-state">{children}</div>;
}

/**
 * The agents panel, on the cloud's Agent tab of the viewer's right panel,
 * after Inspect and Changes: over the canvas's right edge on desktop, as
 * Inspect is, and in the panel's bottom sheet on a phone, whose grabber and
 * close control the package draws. The tab's head names the session's
 * agent, or Agent with no session, and the session's state, with End
 * session where the reader can end it: the starter, or an owner or admin.
 * End session acts at once, because the session keeps its change. Its body
 * scrolls between that head and what stays under it: the notices, the
 * composer and Publish. `sheet` closes the phone's sheet, where the dock
 * then names the Agent tab.
 */
export function AgentPanel({
  viewport,
  title = agentCopy.panel,
  status,
  children,
  footer,
  expanded = false,
  sheet = "open",
  end = false,
}: {
  viewport: Viewport;
  /** The agent's name in a session, or the panel's name without one. */
  title?: string;
  status?: AgentStatus;
  children: ReactNode;
  footer?: ReactNode;
  /** Whether a phone's sheet opens at its expanded height. */
  expanded?: boolean;
  /** Whether a phone's sheet is open on the tab or closed. */
  sheet?: "open" | "closed";
  /** Whether the reader can end the session, which draws End session. */
  end?: boolean;
}) {
  return (
    <RightPanel
      changes={currentScreen.changed}
      shown="agent"
      sheet={
        viewport === "mobile" && sheet === "open"
          ? openSheet(expanded)
          : closedSheet
      }
    >
      <div className="fo-agent-tab">
        <div className="fo-agent-head">
          <AgentHead title={title} status={status} />
          {end && (
            <Action
              instance="agent-end"
              label={agentCopy.end.action}
              tone="quiet"
              size="sm"
            />
          )}
        </div>
        <div className="fo-agent-body">{children}</div>
        {footer}
      </div>
    </RightPanel>
  );
}
