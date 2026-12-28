import { createContext, useContext, type ReactNode } from "react";

import { optional, useDesignInstance } from "../../library/composition.js";
import { keyChordOf } from "../../library/keys/key_table.js";
import { floatingPanel } from "../../library/panels/floating-panel.js";
import { panelTabs } from "../../library/panels/panel-tabs.js";
import { useDesignNavigation } from "../../parts/design_navigation.js";

import type { CanvasDestination } from "./destinations.js";
import type { CanvasEntry } from "./entries.js";

/**
 * A tab of the right panel, which also sets what a click on a frame does:
 * Browse acts on the page, or on nothing while its compare mode compares
 * versions, and Inspect selects.
 */
export type PanelTab = "browse" | "inspect";

/** Whether the right panel draws as the phone's bottom sheet. */
const PanelSheet = createContext(false);

/**
 * Whether the panel that holds a part is the phone's bottom sheet, whose
 * Inspect has no separator, because the sheet's grabber takes a drag.
 */
export function usePanelSheet(): boolean {
  return useContext(PanelSheet);
}

/**
 * The right panel's tabs, in their order: Browse always, and Inspect on an
 * entry that a reader can inspect, a screen or a component. The
 * selected tab opens this artboard. Another tab opens the artboard that the
 * navigation state names for it, and stays a picture while no Canvas
 * artboard shows that tab. Each tab names its key, and a hovered tab shows
 * its tooltip.
 */
function PanelTabs({
  design,
  entry,
  hint,
  selected,
}: {
  design: CanvasDestination;
  entry: CanvasEntry;
  hint: string | undefined;
  selected: PanelTab;
}) {
  const transitions = useDesignNavigation().canvas ?? {};
  const destination = (tab: PanelTab, other: CanvasDestination | undefined) =>
    optional("destination", tab === selected ? design : other);
  return (
    <panelTabs.Component
      moklyInstance={useDesignInstance("panel-tabs")}
      tabs={[
        {
          id: "browse",
          label: "Browse",
          keys: keyChordOf("browse"),
          ...destination("browse", transitions.browseTab),
        },
        ...(entry.inspectable
          ? [
              {
                id: "inspect" as const,
                label: "Inspect",
                keys: keyChordOf("inspect"),
                ...destination("inspect", transitions.inspectTab),
              },
            ]
          : []),
      ]}
      selected={selected}
      {...optional("hint", hint)}
    />
  );
}

/**
 * The floating right panel: the tab strip in its head, and the selected
 * tab's body, which Inspect splits between the Layers tree and the details.
 * In the compact form it is the panel sheet, with the same tabs.
 */
export function RightPanel({
  children,
  close,
  design,
  entry,
  hint,
  selected,
  sheet,
}: {
  children: ReactNode;
  close?: CanvasDestination | undefined;
  design: CanvasDestination;
  entry: CanvasEntry;
  /** The control that the pointer hovers, which shows its tooltip if it is a tab. */
  hint?: string | undefined;
  selected: PanelTab;
  sheet: boolean;
}) {
  return (
    <floatingPanel.Component
      moklyInstance={useDesignInstance("right-panel")}
      side="right"
      label="Panel"
      sheet={sheet}
      {...optional("closeDestination", sheet ? close : undefined)}
      head={
        <PanelTabs
          design={design}
          entry={entry}
          hint={hint}
          selected={selected}
        />
      }
    >
      <div className="cv-ins" data-cv-tab={selected}>
        <PanelSheet.Provider value={sheet}>{children}</PanelSheet.Provider>
      </div>
    </floatingPanel.Component>
  );
}
