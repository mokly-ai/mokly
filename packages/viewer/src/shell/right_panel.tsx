/**
 * The right panel of the routed entry: it floats over the canvas's right
 * edge, or opens as the panel's sheet in the compact layout. Its head is the
 * tab strip: Browse always, Inspect where the entry has something to
 * inspect, and Changes where the entry has it, in that order. Its body
 * scrolls the selected tab's content while the strip stays. The store holds
 * the selected tab, which survives in-shell navigation to an entry that has
 * it; once the shell knows that an entry lacks the selected tab, Browse is
 * selected. The panel tells the store which tab it shows, so the dock names
 * that tab, and it tells the frame registry, whose element reads and frame
 * Inspect state follow Inspect, and whose highlights only draw while the
 * Browse tab shows. The bodies of the other tabs stay mounted and hidden, so
 * their folded sections and fields keep their state. A separator on the
 * panel's left edge resizes it, as the catalogue's resizes the catalogue.
 */

import { useEffect, useLayoutEffect, type ReactNode } from "react";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import {
  PanelTabBody,
  PanelTabs,
  type PanelTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellIdentifierScope } from "./identifier_context.js";
import { useRightPanelResize } from "./panel_resize.js";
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
 * The tab that the panel shows: the store's, where the entry has it, and
 * Browse otherwise.
 */
export function shownPanelTab(
  stored: PanelTab,
  offered: EntryPanelTabs,
): PanelTab {
  return stored !== "browse" && offered[stored] ? stored : "browse";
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
  const identifier = useShellIdentifierScope();
  const elements = useShellRoot()?.elements;
  const offered = {
    changes: changes !== undefined,
    inspect: inspect !== undefined,
  };
  const stored = store.state.panelTab;
  const tab = shownPanelTab(stored, offered);
  const registry = useOptionalShellFrameRegistry();
  const resize = useRightPanelResize();
  useLayoutEffect(() => {
    if (!registry) return;
    registry.elements.setDemand({ inspect: tab === "inspect" });
    registry.inspection.highlightModes.showBrowse(tab === "browse");
    return () => {
      registry.elements.setDemand({ inspect: false });
      registry.inspection.highlightModes.showBrowse(false);
    };
  }, [registry, tab]);
  // The dock names the tab that the panel shows, also before the shell
  // knows whether the entry has the stored one.
  useLayoutEffect(() => {
    store.showPanelTab(tab);
  }, [tab]);
  useLayoutEffect(() => () => store.showPanelTab(undefined), []);
  useEffect(() => {
    if (settled && stored !== tab) store.setPanelTab(tab);
  }, [settled, stored, tab]);
  const tabId = (id: PanelTab) => identifier(`mb-panel-tab-${id}`);
  const panelId = (id: PanelTab) => identifier(`mb-panel-body-${id}`);
  const body = (id: PanelTab, content: ReactNode) => (
    <PanelTabBody hidden={tab !== id} id={panelId(id)} labelledBy={tabId(id)}>
      {content}
    </PanelTabBody>
  );
  return (
    <FloatingPanel
      head={
        <PanelTabs
          onSelect={(next) => store.setPanelTab(next)}
          panelId={panelId}
          selected={tab}
          selectedRef={elements?.panelTab}
          tabId={tabId}
          tabs={[
            BROWSE,
            ...(offered.inspect ? [INSPECT] : []),
            ...(offered.changes ? [CHANGES] : []),
          ]}
        />
      }
      id={identifier("mb-panel")}
      label="Panel"
      noun="panel"
      ref={elements?.panel}
      resize={resize}
      scroll
      sheet={usePanelSheet()}
      side="right"
    >
      {body("browse", browse)}
      {offered.inspect ? body("inspect", inspect) : null}
      {offered.changes ? body("changes", changes) : null}
    </FloatingPanel>
  );
}
