/**
 * The drawing of the right panel, which the entry's panel and the panel with
 * no entry share: the floating panel, or its sheet in the compact layout,
 * whose head is the tab strip and whose body holds each tab's content. The
 * strip lists the shell's tabs that the caller gives, and last the host's
 * tabs, in the host's order. The bodies of the tabs that do not show stay
 * mounted and hidden, so their state stays. The frame tells the store which
 * tab it shows, so the dock names that tab, and nothing once it unmounts.
 */

import { useLayoutEffect, type ReactNode } from "react";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
  type PanelStripTab,
  type PanelTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

import { hostTabSlot, panelTabKey, useHostTabs } from "./host_tab.js";
import { useShellIdentifierScope } from "./identifier_context.js";
import { useRightPanelResize } from "./panel_resize.js";
import { useShellRoot } from "./root_context.js";
import { usePanelSheet } from "./sheets.js";
import { useShellStore } from "./store_context.js";

/** One of the shell's tabs of the panel, with its content. */
export interface ShellPanelTab {
  item: PanelTabItem<PanelTab>;
  content: ReactNode;
}

export function RightPanelFrame({
  shellTabs,
  tab,
}: {
  /** The shell's tabs that the panel lists, in the strip's order. */
  shellTabs: readonly ShellPanelTab[];
  /** The tab that the panel shows. */
  tab: PanelStripTab;
}) {
  const store = useShellStore();
  const hostTabs = useHostTabs();
  const identifier = useShellIdentifierScope();
  const elements = useShellRoot()?.elements;
  const resize = useRightPanelResize();
  // The dock names the tab that the panel shows, also before the shell
  // knows whether the entry has the stored one.
  useLayoutEffect(() => {
    store.showPanelTab(tab);
  }, [tab]);
  useLayoutEffect(() => () => store.showPanelTab(undefined), []);
  const tabId = (id: PanelStripTab) =>
    identifier(`mb-panel-tab-${panelTabKey(id)}`);
  const panelId = (id: PanelStripTab) =>
    identifier(`mb-panel-body-${panelTabKey(id)}`);
  const tabs: PanelTabItem<PanelStripTab>[] = [
    ...shellTabs.map(({ item }) => item),
    ...hostTabs.map(({ id, label }) => ({ id, label })),
  ];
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
      id={resize && identifier("mb-panel")}
      label="Panel"
      noun="panel"
      ref={elements?.panel}
      resize={resize}
      scroll
      sheet={usePanelSheet(tab)}
      side="right"
    >
      {shellTabs.map(({ item, content }) => (
        <PanelTabBody
          hidden={tab !== item.id}
          id={panelId(item.id)}
          key={item.id}
          labelledBy={tabId(item.id)}
        >
          {content}
        </PanelTabBody>
      ))}
      {hostTabs.map((host) => (
        <PanelHostTabBody
          hidden={tab !== host.id}
          id={panelId(host.id)}
          key={host.id}
          labelledBy={tabId(host.id)}
          slotRef={elements?.slots.ref(hostTabSlot(host.id))}
        >
          {host.content}
        </PanelHostTabBody>
      ))}
    </FloatingPanel>
  );
}
