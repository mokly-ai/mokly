import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { FloatingPanel } from "@mokly/ui/floating-panel";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import { StatusDot } from "../../../entries/design/status-dot.mockup";
import { agentCopy } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/** The width that the panel takes in the `sidePanel` slot on desktop, in px. */
export const agentPanelWidth = 360;

/** The id that joins the panel to its heading, unique in the document. */
const titleId = "mkc-agent-title";

/** The session's state beside the agent's name, with its status dot. */
export interface AgentStatus {
  label: string;
  tone: "neutral" | "success" | "warning";
}

/**
 * The sheet that the panel opens as on a phone: open at its compact height,
 * so a strip of the stage stays visible above it for picking, or at its
 * expanded height, where a notice or a refusal under the log needs the room.
 */
function openSheet(expanded: boolean): FloatingPanelSheet {
  return {
    expanded,
    onClose: staticNoop,
    onExpandedChange: staticNoop,
    open: true,
  };
}

/** The panel's head: the agent's mark and name, and the session's state. */
function AgentHead({ title, status }: { title: string; status?: AgentStatus }) {
  return (
    <div className="fo-agent-identity">
      <span className="fo-agent-mark">
        <AgentGlyph name="agent" size={14} />
      </span>
      <h2 className="fo-agent-title" id={titleId}>
        {title}
      </h2>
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
 * The agents panel. On desktop it fills the viewer's `sidePanel` slot beside
 * the stage, ruled off at its start, with its own Close. On a phone it opens
 * as the package's bottom sheet over the stage, whose grabber and close
 * control the package draws. The body scrolls between the head and what
 * stays under it: the notices, the composer and Publish.
 */
export function AgentPanel({
  viewport,
  title = agentCopy.panel,
  status,
  children,
  footer,
  expanded = false,
}: {
  viewport: Viewport;
  /** The agent's name in a session, or the panel's name without one. */
  title?: string;
  status?: AgentStatus;
  children: ReactNode;
  footer?: ReactNode;
  /** Whether a phone's sheet opens at its expanded height. */
  expanded?: boolean;
}) {
  const head = <AgentHead title={title} status={status} />;
  const body = (
    <>
      <div className="fo-agent-body">{children}</div>
      {footer}
    </>
  );
  if (viewport === "mobile")
    return (
      <FloatingPanel
        head={head}
        interactive={false}
        label={agentCopy.panel}
        noun="agent"
        sheet={openSheet(expanded)}
        side="right"
      >
        <div className="fo-agent-sheet">{body}</div>
      </FloatingPanel>
    );
  return (
    <section className="fo-agent-panel" aria-labelledby={titleId}>
      <div className="fo-agent-head">
        {head}
        <Action
          instance="agent-close"
          label="Close agent panel"
          icon="close"
          iconOnly
          tone="quiet"
          size="sm"
        />
      </div>
      {body}
    </section>
  );
}
