/**
 * The right panel of the routed entry: it floats over the canvas's right
 * edge, or opens as the panel's sheet in the compact layout. Its head is the
/**
 * The right panel of the routed entry: it floats over the canvas's right
 * edge, or opens as the panel's sheet in the compact layout. Its head is the
 * tab strip: Browse always, Inspect where the entry has something to
 * inspect, Changes where the entry has it, and the host's tab last where the
 * host gives one, in that order. Its body shows the selected tab's content
 * while the strip stays. The store holds the selected tab, which survives
 * in-shell navigation to an entry that has it; once the shell knows that an
 * entry lacks the selected tab, Browse is selected. The panel tells the store
 * which tab it shows, so the dock names that tab, and it tells the frame
 * registry, whose element reads and frame Inspect state follow Inspect and
 * the host's tab, where a click selects as in Inspect, and whose highlights
 * only draw while the Browse tab shows. The bodies of the other tabs stay
 * mounted and hidden, so their folded sections, their fields and the host's
 * content keep their state.
 */

import { useEffect, useLayoutEffect, type ReactNode } from "react";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
  type PanelStripTab,
  type PanelTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

import { tabCanvasMode } from "./canvas_modes.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useHostTab } from "./host_tab.js";
import { useShellIdentifierScope } from "./identifier_context.js";
import { useShellRoot } from "./root_context.js";
import { usePanelSheet } from "./sheets.js";
import { useShellStore } from "./store_context.js";

const BROWSE: PanelTabItem = { id: "browse", label: "Browse" };
const INSPECT: PanelTabItem = { id: "inspect", label: "Inspect" };
const CHANGES: PanelTabItem = { id: "changes", label: "Changes" };

/** The tabs that an entry has besides Browse, which every entry has. */
export interface EntryPanelTabs {
  changes: boolean;
  inspect: boolean;
}

/**
 * The tab that the panel shows: the store's, where the panel has it, and
 * Browse otherwise. The panel has the host's tab while the host gives one.
 */
function shownPanelTab(
  stored: PanelStripTab,
  offered: EntryPanelTabs,
  hasHostTab: boolean,
): PanelStripTab {
  if (stored === "host") return hasHostTab ? "host" : "browse";
  return stored !== "browse" && offered[stored] ? stored : "browse";
}

/** The tab that the routed entry's panel shows, by the tabs that it has. */
export function useShownPanelTab(offered: EntryPanelTabs): PanelStripTab {
  const stored = useShellStore().state.panelTab;
  return shownPanelTab(stored, offered, useHostTab() !== undefined);
}

export function EntryRightPanel({
  browse,
  changes,
  inspect,
  settled = true,
}: {
  /** The Browse tab's content: the entry itself. */
  browse: ReactNode;
  /** The Changes tab's content. Without it, the entry has no Changes tab. */
  changes?: ReactNode;
  /**
   * Inspect's content: the selection. Without it, the entry has no Inspect
   * tab, because Inspect would hold nothing.
   */
  inspect?: ReactNode;
  /**
   * Whether the shell knows yet which tabs the entry has, such as once its
   * comparison eligibility is known.
   */
  settled?: boolean | undefined;
}) {
  const store = useShellStore();
  const host = useHostTab();
  const slotRef = useShellRoot()?.elements.slots.ref("hostTab");
  const identifier = useShellIdentifierScope();
  const elements = useShellRoot()?.elements;
  const offered = {
    changes: changes !== undefined,
    inspect: inspect !== undefined,
  };
  const stored = store.state.panelTab;
  const tab = shownPanelTab(stored, offered, host !== undefined);
  // The host's tab follows Inspect's canvas rules, so it reads elements too.
  const selecting = tabCanvasMode(tab, offered.inspect) === "inspect";
  const registry = useOptionalShellFrameRegistry();
  useLayoutEffect(() => {
    if (!registry) return;
    registry.elements.setDemand({ inspect: selecting });
    registry.inspection.highlightModes.showBrowse(tab === "browse");
    return () => {
      registry.elements.setDemand({ inspect: false });
      registry.inspection.highlightModes.showBrowse(false);
    };
  }, [registry, selecting, tab]);
  // The dock names the tab that the panel shows, also before the shell
  // knows whether the entry has the stored one.
  useLayoutEffect(() => {
    store.showPanelTab(tab);
  }, [tab]);
  useLayoutEffect(() => () => store.showPanelTab(undefined), []);
  useEffect(() => {
    if (settled && stored !== tab) store.setPanelTab(tab);
  }, [settled, stored, tab]);
  const tabId = (id: PanelStripTab) => identifier(`mb-panel-tab-${id}`);
  const panelId = (id: PanelStripTab) => identifier(`mb-panel-body-${id}`);
  const body = (id: PanelTab, content: ReactNode) => (
    <PanelTabBody hidden={tab !== id} id={panelId(id)} labelledBy={tabId(id)}>
      {content}
    </PanelTabBody>
  );
  const tabs: PanelTabItem[] = [
    BROWSE,
    ...(offered.inspect ? [INSPECT] : []),
    ...(offered.changes ? [CHANGES] : []),
  ];
  if (host) tabs.push({ id: "host", label: host.label });
  return (
    <FloatingPanel
      head={
        <PanelTabs
          onSelect={(next) => store.choosePanelTab(next)}
          panelId={panelId}
          selected={tab}
          selectedRef={elements?.panelTab}
          tabId={tabId}
          tabs={tabs}
        />
      }
      label="Panel"
      noun="panel"
      ref={elements?.panel}
      scroll
      sheet={usePanelSheet(tab)}
      side="right"
    >
      {body("browse", browse)}
      {offered.inspect ? body("inspect", inspect) : null}
      {offered.changes ? body("changes", changes) : null}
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
