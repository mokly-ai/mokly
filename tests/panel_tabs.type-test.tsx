/**
 * Compile-only cases of `@mokly/ui/panel-tabs`: the uses of the released
 * strip, which keep its Browse, Inspect and Changes tabs, a host that adds
 * tabs of its own, and the callbacks for the built-in tabs alone that such a
 * host's strip refuses. The type check reads this file, and no runner runs
 * it.
 */
import { useState, type ComponentProps } from "react";

import {
  PanelTabs,
  type PanelTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

const BODIES: Record<PanelTab, string> = {
  browse: "body-browse",
  changes: "body-changes",
  inspect: "body-inspect",
};
const TABS: PanelTabItem[] = [
  { id: "browse", label: "Browse" },
  { id: "changes", label: "Changes" },
];

/** An item's id keys a map of the built-in tabs. */
const _bodies = TABS.map((item) => BODIES[item.id]);

/** A setter of the built-in tab, and callbacks that read the same map. */
function _released() {
  const [tab, setTab] = useState<PanelTab>("browse");
  return (
    <PanelTabs
      onSelect={setTab}
      panelId={(id) => BODIES[id]}
      selected={tab}
      tabId={(id) => `tab-${BODIES[id]}`}
      tabs={TABS}
    />
  );
}

/** A host's wrapper, whose props `ComponentProps` reads. */
function Strip(props: ComponentProps<typeof PanelTabs>) {
  return <PanelTabs {...props} />;
}

function _wrapped() {
  const [tab, setTab] = useState<PanelTab>("browse");
  return (
    <Strip
      onSelect={setTab}
      panelId={(id) => BODIES[id]}
      selected={tab}
      tabId={(id) => `tab-${BODIES[id]}`}
      tabs={TABS}
    />
  );
}

/** A helper that a host wrote for the released strip. */
function releasedTabId(tab: PanelTab): string {
  return `tab-${BODIES[tab]}`;
}

/** A released host whose `onSelect` takes only the tabs that it lists. */
function _releasedListedTabs(choose: (tab: "browse" | "changes") => void) {
  return (
    <PanelTabs
      onSelect={choose}
      panelId={(id) => BODIES[id]}
      selected="browse"
      tabId={releasedTabId}
      tabs={TABS}
    />
  );
}

/** A host that adds a tab names the strip's tabs in its own union. */
type HostTab = PanelTab | "agent";
const HOST_BODIES: Record<HostTab, string> = { ...BODIES, agent: "body-agent" };
const HOST_TABS: PanelTabItem<HostTab>[] = [
  ...TABS,
  { id: "agent", label: "Agent" },
];

function _hostTabs() {
  const [tab, setTab] = useState<HostTab>("agent");
  return (
    <PanelTabs
      onSelect={setTab}
      panelId={(id) => HOST_BODIES[id]}
      selected={tab}
      tabId={(id) => `tab-${HOST_BODIES[id]}`}
      tabs={HOST_TABS}
    />
  );
}

function _hostTabIds(choose: (tab: HostTab) => void) {
  return (
    <PanelTabs
      onSelect={(id) => {
        // @ts-expect-error The strip's ids include the host's own tab.
        const builtIn: PanelTab = id;
        choose(builtIn);
      }}
      panelId={(id) => HOST_BODIES[id]}
      selected="agent"
      tabId={(id) => `tab-${HOST_BODIES[id]}`}
      tabs={HOST_TABS}
    />
  );
}

/**
 * The props of a strip of the host's tabs, without `onSelect`. Each callback
 * takes every tab, so only a callback that a case adds can fail.
 */
function hostStrip(selected: HostTab) {
  return {
    panelId: (id: HostTab) => HOST_BODIES[id],
    selected,
    tabId: (id: HostTab) => `tab-${HOST_BODIES[id]}`,
    tabs: HOST_TABS,
  };
}

/** The host's strip, with an `onSelect` that takes every tab. */
function _hostStrip(choose: (tab: HostTab) => void) {
  return <PanelTabs {...hostStrip("agent")} onSelect={choose} />;
}

/**
 * The strip gives each callback every tab of the host's union, so a callback
 * for the built-in tabs alone does not fit, here and in the next two cases.
 * No signature then takes the strip, which the type check reports at its tag.
 */
function _builtInPanelId(choose: (tab: HostTab) => void) {
  return (
    // @ts-expect-error The strip also gives `panelId` the host's tab.
    <PanelTabs
      {...hostStrip("agent")}
      onSelect={choose}
      panelId={(id: PanelTab) => BODIES[id]}
    />
  );
}

function _builtInSelect(choose: (tab: PanelTab) => void) {
  return (
    // @ts-expect-error The strip also gives `onSelect` the host's tab.
    <PanelTabs {...hostStrip("agent")} onSelect={choose} />
  );
}

/** A host that adds a tab and keeps a helper that it wrote for the released strip. */
function _upgradedHost(choose: (tab: HostTab) => void) {
  return (
    // @ts-expect-error The strip also gives `tabId` the host's tab.
    <PanelTabs
      {...hostStrip("agent")}
      onSelect={choose}
      tabId={releasedTabId}
    />
  );
}
