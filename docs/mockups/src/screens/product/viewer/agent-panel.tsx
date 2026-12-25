import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { AgentLog } from "@mokly/ui/agent-log";
import { AgentTab } from "@mokly/ui/agent-tab";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { expandsSheet, UnderLogParts } from "./agent-under";
import type { UnderLog } from "./agent-under";
import { closedSheet, RightPanel } from "./published-panel";

/**
 * The right panel's sheet on a phone while the Agent tab shows: open at its
 * compact height, so a strip of the stage stays visible above it while the
 * session changes the screens, or at its expanded height, where a notice or
 * a refusal takes the place of the reader's composer or stands around it.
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
 * The session's log: the package's log region, which a keyboard reader can
 * scroll, and which shows its newest entries at its foot, as a conversation
 * does, while its entries keep their order for assistive technology.
 */
export function SessionLog({ children }: { children: ReactNode }) {
  return <AgentLog label={agentCopy.log}>{children}</AgentLog>;
}

/**
 * The agents panel, on the cloud's Agent tab, the host tab of the viewer's
 * right panel, after Browse, Inspect and Changes: over the canvas's right
 * edge on desktop, at the panel's width, and in the panel's bottom sheet on a
 * phone, whose grabber and close control the package draws. The tab has no
 * close control of its own. Its content is the package's tab column: its head is
 * the tab row and the branch line of an agent branch, and a branch that
 * Mokly did not make has none. Its body scrolls between that head and what
 * stays under it, `under`, whose kind decides whether a phone's sheet opens
 * at its expanded height. `sheet` closes the phone's sheet, where the dock
 * then names the Agent tab.
 */
export function AgentPanel({
  viewport,
  head,
  children,
  under,
  sheet = "open",
  status,
}: {
  viewport: Viewport;
  /** The tab row and the branch line of an agent branch. */
  head?: ReactNode;
  children: ReactNode;
  under: UnderLog;
  /** Whether a phone's sheet is open on the tab or closed. */
  sheet?: "open" | "closed";
  /** What a screen reader hears at this moment, such as "Working". */
  status?: string | undefined;
}) {
  return (
    <RightPanel
      changes={currentScreen.changed}
      shown="agent"
      sheet={
        viewport === "mobile" && sheet === "open"
          ? openSheet(expandsSheet(under))
          : closedSheet
      }
    >
      <AgentTab
        head={head}
        status={status}
        foot={
          under.kind === "none" ? undefined : <UnderLogParts under={under} />
        }
      >
        {children}
      </AgentTab>
    </RightPanel>
  );
}
