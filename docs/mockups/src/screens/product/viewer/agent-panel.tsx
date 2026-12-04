import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { closedSheet, RightPanel } from "./published-panel";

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

/**
 * The State composition inside the panel's body, where the tab holds no log:
 * a draft's empty session, or a start that the plan refuses.
 */
export function PanelState({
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
    <div className="fo-agent-state">
      <section className="fo-state">
        <span className="fo-state-glyph">{glyph}</span>
        <h3 className="fo-state-title">{title}</h3>
        {detail && <p className="fo-state-detail">{detail}</p>}
        {action && <div className="fo-state-action">{action}</div>}
      </section>
    </div>
  );
}

/**
 * The agents panel, on the cloud's Agent tab of the viewer's right panel,
 * after Inspect and Changes: over the canvas's right edge on desktop, 440px
 * wide, or 412px below the package's 73.75rem panel step, and in the
 * panel's bottom sheet on a phone, whose grabber and close
 * control the package draws. The tab has no close control of its own. Its
 * head is the tab row and the branch line of an agent branch, and a branch
 * that Mokly did not make has none. Its body scrolls between that head and
 * what stays under it: the notices and the composer. `sheet` closes the
 * phone's sheet, where the dock then names the Agent tab.
 */
export function AgentPanel({
  viewport,
  head,
  children,
  footer,
  expanded = false,
  sheet = "open",
}: {
  viewport: Viewport;
  /** The tab row and the branch line of an agent branch. */
  head?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Whether a phone's sheet opens at its expanded height. */
  expanded?: boolean;
  /** Whether a phone's sheet is open on the tab or closed. */
  sheet?: "open" | "closed";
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
        {head}
        <div className="fo-agent-body">{children}</div>
        {footer}
      </div>
    </RightPanel>
  );
}
