import type { ReactNode } from "react";

import { CompareModes } from "@mokly/ui/compare-modes";
import { FloatingPanel } from "@mokly/ui/floating-panel";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";
import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
} from "@mokly/ui/panel-tabs";
import type { PanelTab, PanelTabItem } from "@mokly/ui/panel-tabs";

import { staticNoop } from "../../../components/static-controls";
import { agentCopy } from "../../../fixtures/agent-copy";
import { commentCopy } from "../../../fixtures/comment-copy";

/**
 * The panel's sheet in the compact layout: closed in every drawing that
 * shows Browse or Changes, because a phone shows the canvas with its dock,
 * and a wide canvas shows the panel whatever its sheet's state is.
 */
export const closedSheet: FloatingPanelSheet = {
  expanded: false,
  onClose: staticNoop,
  onExpandedChange: staticNoop,
  open: false,
};

/**
 * A tab of the right panel that the cloud's viewer has: the package's own
 * tabs, and the host tabs that the app adds, `comments`, the id of the
 * Comments tab, and `agent`, the id of the Agent tab.
 */
export type CloudPanelTab = PanelTab | "comments" | "agent";

/** The right panel's tabs, in the order the strip lists them. */
const tabItems = {
  browse: { id: "browse", label: "Browse" },
  inspect: { id: "inspect", label: "Inspect" },
  changes: { id: "changes", label: "Changes" },
  comments: { id: "comments", label: commentCopy.title },
  agent: { id: "agent", label: agentCopy.tab },
} as const satisfies Record<CloudPanelTab, PanelTabItem<CloudPanelTab>>;

/**
 * The tabs that the strip lists: Browse and Inspect, which every published
 * screen has, Changes where the entry has it, and the cloud's host tabs
 * where the reader has them: Comments for a reader with member access, and
 * Agent after it for a reader with member access and a connected GitHub
 * account, on a project that Mokly can push to.
 */
function panelTabs(
  changes: boolean,
  comments: boolean,
  agent: boolean,
): PanelTabItem<CloudPanelTab>[] {
  return [
    tabItems.browse,
    tabItems.inspect,
    ...(changes ? [tabItems.changes] : []),
    ...(comments ? [tabItems.comments] : []),
    ...(agent ? [tabItems.agent] : []),
  ];
}

/** The ids that join each tab to its body, unique in the drawing's document. */
export const tabId = (tab: CloudPanelTab) => "mkc-panel-tab-" + tab;
export const panelId = (tab: CloudPanelTab) => "mkc-panel-body-" + tab;

/**
 * The Changes tab's body: what the cloud draws first, such as its Mokly
 * check, then the compare modes at Current, whose tiles are inert text, as
 * the viewer offers them: every mode for shown views that changed, and none
 * otherwise. The publication's comparison evidence is not part of the
 * fixture, so the drawing draws none, and no comparison loaded.
 */
export function PublishedChanges({
  eligible,
  start,
}: {
  /** Whether the shown views changed, which offers the compare modes. */
  eligible: boolean;
  start?: ReactNode;
}) {
  return (
    <>
      {start}
      {eligible ? (
        <CompareModes
          comparable
          interactive={false}
          loaded={false}
          mode="current"
          together={false}
        />
      ) : null}
    </>
  );
}

/**
 * A tab whose body a drawing draws: Browse, which a full page load opens on
 * a branch, or Changes, which a pull request's drawing opens. No drawing
 * opens Inspect, which shows a selection on the canvas.
 */
export type DrawnPanelTab = Exclude<PanelTab, "inspect">;

/**
 * The right panel over the canvas's right edge, as the viewer draws it: the
 * package's tab strip, with Browse and Inspect always, because a published
 * screen has something to inspect, Changes where the entry has it and the
 * cloud's Comments and Agent tabs, the panel's host tabs, where the reader
 * has them, as pictures of the tabs with the shown one current, and the
 * body of the shown tab, in the package's bottom sheet on a phone. A static
 * document shows one tab, so it draws only that tab's body. A host tab's
 * body is the package's host tab body, whose `hostTab` slot holds the
 * cloud's content. That content fills the panel and scrolls its own parts.
 */
export function RightPanel({
  changes,
  comments = true,
  agent = true,
  shown,
  sheet = closedSheet,
  children,
}: {
  /** Whether the entry has a Changes tab. */
  changes: boolean;
  /** Whether the reader has the Comments tab, which its body needs. */
  comments?: boolean;
  /** Whether the reader has the Agent tab, which the Agent tab's body needs. */
  agent?: boolean;
  shown: CloudPanelTab;
  sheet?: FloatingPanelSheet;
  children: ReactNode;
}) {
  const host = shown === "agent" || shown === "comments";
  return (
    <FloatingPanel
      head={
        <PanelTabs
          interactive={false}
          onSelect={staticNoop}
          panelId={panelId}
          selected={shown}
          tabId={tabId}
          tabs={panelTabs(
            changes,
            comments || shown === "comments",
            agent || shown === "agent",
          )}
        />
      }
      interactive={false}
      label="Panel"
      noun="panel"
      scroll
      sheet={sheet}
      side="right"
    >
      {host ? (
        <PanelHostTabBody id={panelId(shown)} labelledBy={tabId(shown)}>
          {children}
        </PanelHostTabBody>
      ) : (
        <PanelTabBody id={panelId(shown)} labelledBy={tabId(shown)}>
          {children}
        </PanelTabBody>
      )}
    </FloatingPanel>
  );
}

/**
 * The right panel on Browse or Changes: Changes where the entry has it, and
 * Browse otherwise. `comments` and `agent` say whether the strip lists the
 * Comments tab and the Agent tab.
 */
export function PublishedPanel({
  browse,
  changes,
  tab,
  comments,
  agent,
}: {
  browse: ReactNode;
  /** The Changes tab's body. Without it, the entry has no Changes tab. */
  changes?: ReactNode;
  /** The shown tab, which is Browse when the entry has no Changes. */
  tab: DrawnPanelTab;
  comments: boolean;
  agent: boolean;
}) {
  const shown = changes === undefined ? "browse" : tab;
  return (
    <RightPanel
      changes={changes !== undefined}
      comments={comments}
      agent={agent}
      shown={shown}
    >
      {shown === "changes" ? changes : browse}
    </RightPanel>
  );
}
