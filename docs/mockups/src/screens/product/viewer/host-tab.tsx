import type { CSSProperties, ReactNode } from "react";

import { CanvasIcon } from "@mokly/ui/icons";
import type { PanelTab } from "@mokly/ui/panel-tabs";

import "../../../../styles/product/viewer-host-tab.css";
import { AgentGlyph } from "../agent-icons";

/**
 * The cloud's Agent tab, the host tab that holds the agents panel in the
 * viewer's right panel after Browse, Inspect and Changes. The package's tab
 * strip and dock know only their own three tabs, so the drawings depict the strip,
 * the dock and the host tab's body here, with the package's own classes and
 * in the shape of the package's static depictions, so they keep the
 * package's look, and `viewer-host-tab.css` depicts the right panel's
 * width while the host tab shows. The package's parts replace them once
 * `@mokly/ui` gives the right panel a host tab and its width.
 */

/** A tab of the right panel: the package's three, or the cloud's Agent tab. */
export type ShownTab = PanelTab | "agent";

/** One tab of the strip: its name and its label. */
interface ShownTabItem {
  id: ShownTab;
  label: string;
}

/** The right panel's tabs, in the order the strip lists them. */
const tabItems = {
  browse: { id: "browse", label: "Browse" },
  inspect: { id: "inspect", label: "Inspect" },
  changes: { id: "changes", label: "Changes" },
  agent: { id: "agent", label: "Agent" },
} as const satisfies Record<ShownTab, ShownTabItem>;

/**
 * The tabs that the strip lists: Browse and Inspect, which every published
 * screen has, Changes where the entry has it, and the Agent tab where the
 * reader has it: a reader with member access and a connected GitHub
 * account, on a project that Mokly can push to.
 */
export function panelTabs(
  changes: boolean,
  agent: boolean,
): readonly ShownTabItem[] {
  return [
    tabItems.browse,
    tabItems.inspect,
    ...(changes ? [tabItems.changes] : []),
    ...(agent ? [tabItems.agent] : []),
  ];
}

/** The ids that join each tab to its body, unique in the drawing's document. */
export const tabId = (tab: ShownTab) => "mkc-panel-tab-" + tab;
export const panelId = (tab: ShownTab) => "mkc-panel-body-" + tab;

/**
 * The right panel's tab strip as a static depiction draws it: a group named
 * `Panel`, each tab a picture of itself named by its label, and the shown
 * tab the current one. Each label keeps the width of its bold form.
 */
export function HostPanelTabs({
  tabs,
  selected,
}: {
  tabs: readonly ShownTabItem[];
  selected: ShownTab;
}) {
  return (
    <div aria-label="Panel" className="mbk-panel-tabs mbk-reset" role="group">
      {tabs.map((tab) => (
        <span
          aria-current={tab.id === selected ? "true" : undefined}
          aria-label={tab.label}
          className="mbk-panel-tab mbk-reset"
          data-panel-tab={tab.id}
          id={tabId(tab.id)}
          key={tab.id}
          role="img"
          title={tab.label}
        >
          <span className="mbk-panel-tab-label mbk-reset" data-text={tab.label}>
            {tab.label}
          </span>
        </span>
      ))}
    </div>
  );
}

/** A column that fills what holds it, so the host's log can scroll. */
const fill: CSSProperties = {
  display: "flex",
  flex: 1,
  flexDirection: "column",
  minHeight: 0,
};

/**
 * The host tab's body as the right panel draws it: the package's tab panel,
 * joined to its tab, and in it a host slot that holds the host's content, as
 * the `changesStart` slot holds the Changes tab's. The slot keeps the host's
 * own focus marks, as every host slot does. The drawings name the slot
 * `hostTab`. Both fill the panel's body, in place of a rule of the
 * package's own sheet.
 */
export function HostTabBody({ children }: { children: ReactNode }) {
  return (
    <div
      aria-labelledby={tabId("agent")}
      className="mbk-panel-tab-body mbk-reset"
      id={panelId("agent")}
      role="tabpanel"
      style={fill}
    >
      <div data-mokly-slot="hostTab" style={fill}>
        {children}
      </div>
    </div>
  );
}

/** One control of the dock as a picture of itself. */
function DockPicture({
  control,
  label,
  fit = false,
  children,
}: {
  control: string;
  label: string;
  fit?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-label={label}
      className={"mbk-dock-control mbk-reset" + (fit ? " mbk-dock-fit" : "")}
      data-dock-control={control}
      role="img"
      title={label}
    >
      {children}
    </span>
  );
}

/**
 * The compact layout's dock while the Agent tab is the right panel's current
 * tab: Catalogue, the Agent tab, which opens the panel's sheet on it, and
 * Fit, each a picture of itself. The dock hides while a sheet is open.
 */
export function HostCanvasDock() {
  const rule = <span aria-hidden="true" className="mbk-dock-rule mbk-reset" />;
  return (
    <div
      aria-label="Canvas controls"
      className="mbk-dock mbk-reset"
      data-canvas-dock=""
      role="group"
    >
      <DockPicture control="catalogue" label="Catalogue">
        <CanvasIcon name="layers" size={19} />
        Catalogue
      </DockPicture>
      {rule}
      <DockPicture control="agent" label={tabItems.agent.label}>
        <AgentGlyph name="agent" size={19} />
        {tabItems.agent.label}
      </DockPicture>
      {rule}
      <DockPicture control="fit" label="Fit" fit>
        <CanvasIcon name="fit" size={19} />
      </DockPicture>
    </div>
  );
}
