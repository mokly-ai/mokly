import type { ReactNode } from "react";

import { mockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";
import { AgentAside } from "@mokly/ui/agent-notices";
import { AgentSessionTabs } from "@mokly/ui/agent-session-tabs";
import { AgentTab } from "@mokly/ui/agent-tab";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";
import { localCopy } from "../../../fixtures/local-mode";
import { currentScreen } from "../../../fixtures/viewer-catalogue";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { closedSheet, RightPanel } from "./published-panel";

// status: "ahead" (local mode, agent sessions, Claude)

/**
 * The Agent tab in local mode: the same tab of the right panel, with the
 * sessions of the checkout that the hidden host keeps on the computer. Its
 * head is the tab row alone, because the pill names the checkout's branch.
 * It draws no credit line, spent notice, no-login notice, skipped-login
 * line, Team card, GitHub sign-in notice or sandbox start steps. The line
 * over the composer names the kind of login that `claude` reports, because
 * an API key bills per use.
 */

/** The drawings of the local Agent tab. */
export const localAgentPath = "product/viewer/standalone/local/agent";

/** The start place picker's drawing, which the row's + opens. */
export const localStartPath = "product/viewer/standalone/local/start";

/** One tab of the local row: its session's title or Untitled for a draft. */
export interface LocalSessionTab {
  id: string;
  /** A session's first message, which titles it, or none for a draft. */
  title?: string;
  running?: boolean;
  /** The drawing that the tab opens. */
  to: string;
}

/**
 * The tab row: the checkout's sessions, the shown one current with its ×,
 * then + ("New session"), which opens a draft with the start place picker,
 * and the session history.
 */
export function LocalTabs({
  tabs,
  current,
  screen,
}: {
  tabs: readonly LocalSessionTab[];
  current: number;
  /** The drawing's own entry path, which the shown tab names. */
  screen: string;
}) {
  const shown = tabs[current];
  const title = shown?.title ?? agentCopy.untitled;
  return (
    <AgentSessionTabs
      label={agentCopy.row}
      tabs={tabs.map((tab, index) => ({
        key: tab.id,
        title: tab.title ?? agentCopy.untitled,
        glyph: <AgentGlyph name={tab.running ? "running" : "chat"} size={14} />,
        href: mockLink(index === current ? screen : tab.to),
      }))}
      current={shown?.id ?? ""}
      close={
        <Action
          instance={"local-tab-close-" + (shown?.id ?? "draft")}
          label={agentCopy.close(title)}
          icon="close"
          iconOnly
          tone="quiet"
          size="sm"
        />
      }
      end={
        <>
          <Action
            instance="local-new-session"
            label={agentCopy.newSession}
            icon="start"
            iconOnly
            tone="quiet"
            size="sm"
            to={localStartPath}
          />
          <Action
            instance="local-session-history"
            label={agentCopy.history}
            icon="history"
            iconOnly
            tone="quiet"
            size="sm"
          />
        </>
      }
    />
  );
}

/** The kind of login that `claude auth status` reports. */
export type LoginKind = "subscription" | "api-key";

/** The line over the composer that names the kind of login. */
export function LoginLine({ kind }: { kind: LoginKind }) {
  return (
    <AgentAside place="above">
      {kind === "subscription"
        ? localCopy.agent.subscription
        : localCopy.agent.apiKey}
    </AgentAside>
  );
}

/** The phone's sheet on the tab: open, at its expanded height or not. */
function openSheet(expanded: boolean): FloatingPanelSheet {
  return {
    expanded,
    onClose: staticNoop,
    onExpandedChange: staticNoop,
    open: true,
  };
}

/**
 * The local Agent tab in the right panel, or in its sheet on a phone, which
 * opens at its expanded height where a notice takes the composer's place.
 */
export function LocalAgentPanel({
  viewport,
  head,
  children,
  foot,
  expanded = false,
}: {
  viewport: Viewport;
  head: ReactNode;
  children: ReactNode;
  foot: ReactNode;
  expanded?: boolean;
}) {
  return (
    <RightPanel
      changes={currentScreen.changed}
      shown="agent"
      sheet={viewport === "mobile" ? openSheet(expanded) : closedSheet}
    >
      <AgentTab head={head} foot={foot}>
        {children}
      </AgentTab>
    </RightPanel>
  );
}
