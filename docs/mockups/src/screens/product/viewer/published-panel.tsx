import type { ReactNode } from "react";

import { CompareModes } from "@mokly/ui/compare-modes";
import { FloatingPanel } from "@mokly/ui/floating-panel";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";
import { PanelTabBody } from "@mokly/ui/panel-tabs";
import type { PanelTab } from "@mokly/ui/panel-tabs";

import { staticNoop } from "../../../components/static-controls";

import {
  HostPanelTabs,
  HostTabBody,
  panelId,
  panelTabs,
  tabId,
} from "./host-tab";
import type { ShownTab } from "./host-tab";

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
 * tab strip, with Browse and Inspect always, because a published screen has
 * something to inspect, Changes where the entry has it and the Agent tab
 * where the reader has it, as pictures of the tabs with the shown one
 * current, and the body of the shown tab, in the package's bottom sheet on a
 * phone. A static document shows one tab, so it draws only that tab's body.
 * The Agent tab's body is the cloud's content in a host slot. It fills the
 * panel and scrolls its own log, so the panel's body does not scroll it.
 */
export function RightPanel({
  changes,
  agent = true,
  shown,
  sheet = closedSheet,
  children,
}: {
  /** Whether the entry has a Changes tab. */
  changes: boolean;
  /** Whether the reader has the Agent tab, which the Agent tab's body needs. */
  agent?: boolean;
  shown: ShownTab;
  sheet?: FloatingPanelSheet;
  children: ReactNode;
}) {
  const host = shown === "agent";
  return (
    <FloatingPanel
      head={
        <HostPanelTabs
          tabs={panelTabs(changes, agent || host)}
          selected={shown}
        />
      }
      interactive={false}
      label="Panel"
      noun="panel"
      scroll={!host}
      sheet={sheet}
      side="right"
    >
      {host ? (
        <HostTabBody>{children}</HostTabBody>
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
 * Browse otherwise. `agent` says whether the strip lists the Agent tab.
 */
export function PublishedPanel({
  browse,
  changes,
  tab,
  agent,
}: {
  browse: ReactNode;
  /** The Changes tab's body. Without it, the entry has no Changes tab. */
  changes?: ReactNode;
  /** The shown tab, which is Browse when the entry has no Changes. */
  tab: DrawnPanelTab;
  agent: boolean;
}) {
  const shown = changes === undefined ? "browse" : tab;
  return (
    <RightPanel changes={changes !== undefined} agent={agent} shown={shown}>
      {shown === "changes" ? changes : browse}
    </RightPanel>
  );
}
