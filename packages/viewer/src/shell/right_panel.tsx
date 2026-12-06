/**
 * The right panel of the routed entry: it floats over the canvas's right
 * edge, or opens as the panel's sheet in the compact layout. Its head is the
 * tab strip, Inspect always, Changes where the entry has it, and the host's
 * tab last where the host gives one, and its body shows the selected tab's
 * content while the strip stays. The store holds the selected tab, which
 * survives in-shell navigation to an entry that has it; once the shell knows
 * that an entry has no Changes, Inspect is selected. The body of each other
 * tab stays mounted and hidden, so its folded sections, its fields and the
 * host's content keep their state.
 */

import { useEffect, useLayoutEffect, useMemo, type ReactNode } from "react";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
  type PanelStripTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

import { useHostTab } from "./host_tab.js";
import { useShellIdentifierScope } from "./identifier_context.js";
import { useShellRoot } from "./root_context.js";
import { usePanelSheet } from "./sheets.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";

const INSPECT: PanelTabItem = { id: "inspect", label: "Inspect" };
const CHANGES: PanelTabItem = { id: "changes", label: "Changes" };

/** The tab that the panel shows: the store's, where the panel has it. */
function shownPanelTab(
  stored: PanelStripTab,
  hasChanges: boolean,
  hasHostTab: boolean,
): PanelStripTab {
  if (stored === "changes" && hasChanges) return "changes";
  return stored === "host" && hasHostTab ? "host" : "inspect";
}

/** The tab that the routed entry's panel shows, by whether it has Changes. */
export function useShownPanelTab(hasChanges: boolean): PanelStripTab {
  const stored = useShellStore().state.panelTab;
  return shownPanelTab(stored, hasChanges, useHostTab() !== undefined);
}

/**
 * Whether a click on a frame selects while `tab` shows: in Inspect, and in
 * the host's tab, which stays shown. In Changes a click selects nothing.
 */
export function tabSelects(tab: PanelStripTab): boolean {
  return tab !== "changes";
}

export function EntryRightPanel({
  changes,
  inspect,
  settled = true,
}: {
  /** The Changes tab's content. Without it, the entry has no Changes tab. */
  changes?: ReactNode;
  inspect: ReactNode;
  /**
   * Whether the shell knows yet whether the entry has Changes, such as once
   * its comparison eligibility is known.
   */
  settled?: boolean | undefined;
}) {
  const store = useShellStore();
  const host = useHostTab();
  const slotRef = useShellRoot()?.elements.slots.ref("hostTab");
  const identifier = useShellIdentifierScope();
  const hasChanges = changes !== undefined;
  const stored = store.state.panelTab;
  const tab = shownPanelTab(stored, hasChanges, host !== undefined);
  useEffect(() => {
    if (settled && stored !== tab) store.setPanelTab(tab);
  }, [settled, stored, tab]);
  // The dock names the tab that this panel shows, also while a host names
  // a tab that the entry does not have.
  const latest = useLatestShellStore(store);
  // The panel's tabs, once the shell knows whether the entry has Changes.
  const hasHost = host !== undefined;
  const offered = useMemo<readonly PanelStripTab[] | undefined>(
    () =>
      settled
        ? [
            "inspect",
            ...(hasChanges ? (["changes"] as const) : []),
            ...(hasHost ? (["host"] as const) : []),
          ]
        : undefined,
    [settled, hasChanges, hasHost],
  );
  useLayoutEffect(() => {
    latest.current.showPanelTab(tab, offered);
    return () => latest.current.showPanelTab(undefined);
  }, [latest, offered, tab]);
  const tabId = (id: PanelStripTab) => identifier(`mb-panel-tab-${id}`);
  const panelId = (id: PanelStripTab) => identifier(`mb-panel-body-${id}`);
  const tabs: PanelTabItem[] = hasChanges ? [INSPECT, CHANGES] : [INSPECT];
  if (host) tabs.push({ id: "host", label: host.label });
  return (
    <FloatingPanel
      head={
        <PanelTabs
          onSelect={(next) => store.choosePanelTab(next)}
          panelId={panelId}
          selected={tab}
          tabId={tabId}
          tabs={tabs}
        />
      }
      label="Panel"
      noun="panel"
      scroll
      sheet={usePanelSheet()}
      side="right"
    >
      <PanelTabBody
        hidden={tab !== "inspect"}
        id={panelId("inspect")}
        labelledBy={tabId("inspect")}
      >
        {inspect}
      </PanelTabBody>
      {hasChanges ? (
        <PanelTabBody
          hidden={tab !== "changes"}
          id={panelId("changes")}
          labelledBy={tabId("changes")}
        >
          {changes}
        </PanelTabBody>
      ) : null}
      {host ? (
        <PanelHostTabBody
          hidden={tab !== "host"}
          id={panelId("host")}
          labelledBy={tabId("host")}
          slotRef={slotRef}
        >
          {host.content}
        </PanelHostTabBody>
      ) : null}
    </FloatingPanel>
  );
}
