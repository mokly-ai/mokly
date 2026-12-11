/**
 * Compile-only cases of `@mokly/ui/panel-tabs`: the uses of the released
 * strip, which keep its Browse, Inspect and Changes tabs, and a host that
 * adds tabs of its own. The type check reads this file, and no runner runs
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
