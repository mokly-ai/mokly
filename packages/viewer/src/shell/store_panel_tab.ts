/**
 * The right panel's selected tab in the shell store. The reader chooses a
 * tab in the strip, and a shell rule selects one, such as Inspect for an
 * entry without Changes. A host that names the tab hears each choice of the
 * reader and keeps the tab, so a shell rule leaves it as it is. Otherwise
 * the store keeps the tab and tells the host of each change.
 */

import { useEffect, useLayoutEffect, useRef } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import { compactShell } from "./layout_breakpoint.js";
import type { ShellState } from "./store_state.js";

/** A host's part in the right panel's tab. */
export interface PanelTabControl {
  /** The tab that the host names, or nothing while the store keeps the tab. */
  named: PanelStripTab | undefined;
  /**
   * Hears each tab that the reader chooses, and while the store keeps the
   * tab, each change of it.
   */
  onChange(tab: PanelStripTab): void;
}

/** The state with the tab that the host names, while it names one. */
export function withNamedPanelTab(
  state: ShellState,
  control: PanelTabControl | undefined,
): ShellState {
  const named = control?.named;
  return named === undefined || named === state.panelTab
    ? state
    : { ...state, panelTab: named };
}

/**
 * Keep the store's own tab at the tab that the host names, so a host that
 * stops naming it keeps the shown tab. While the store keeps the tab, tell
 * the host of each change of it once the change commits.
 */
export function usePanelTabControl(
  tab: PanelStripTab,
  setState: Dispatch<SetStateAction<ShellState>>,
  control: PanelTabControl | undefined,
): void {
  const named = control?.named;
  useLayoutEffect(() => {
    if (named === undefined) return;
    setState((current) =>
      current.panelTab === named ? current : { ...current, panelTab: named },
    );
  }, [named, setState]);
  const reported = useRef(tab);
  const latest = useRef(control);
  latest.current = control;
  useEffect(() => {
    if (reported.current === tab) return;
    reported.current = tab;
    const current = latest.current;
    if (current && current.named === undefined) current.onChange(tab);
  }, [tab]);
}

/** The store's actions on the right panel's tab. */
export function panelTabActions(
  setState: Dispatch<SetStateAction<ShellState>>,
  control: PanelTabControl | undefined,
  stateRef: MutableRefObject<ShellState>,
) {
  const keep = (tab: PanelStripTab) =>
    setState((current) =>
      current.panelTab === tab ? current : { ...current, panelTab: tab },
    );
  // A choice names a tab of the mounted panel, and a host hears it only when
  // it differs from the tab that the panel shows.
  const choose = (tab: PanelStripTab) => {
    const state = stateRef.current;
    if (state.panelTabs !== undefined && !state.panelTabs.includes(tab)) return;
    if (control?.named === undefined) keep(tab);
    else if (tab !== shownPanelTabOf(state)) control.onChange(tab);
  };
  return {
    choosePanelTab: choose,
    showPanel(tab: PanelStripTab) {
      choose(tab);
      if (!compactShell()) return;
      setState((current) =>
        current.panelShown === undefined || current.sheet === "panel"
          ? current
          : { ...current, sheet: "panel", sheetExpanded: false },
      );
    },
    setPanelTab(tab: PanelStripTab) {
      if (control?.named === undefined) keep(tab);
    },
    showPanelTab(
      tab: PanelStripTab | undefined,
      tabs?: readonly PanelStripTab[] | undefined,
    ) {
      setState((current) =>
        current.panelShown === tab && sameTabs(current.panelTabs, tabs)
          ? current
          : { ...current, panelShown: tab, panelTabs: tabs },
      );
    },
  };
}

/**
 * The tab that the right panel shows: the mounted panel's report, or the
 * selected tab while no panel is mounted.
 */
export function shownPanelTabOf(state: ShellState): PanelStripTab {
  return state.panelShown ?? state.panelTab;
}

/** Whether two reports name the same tabs in the same order. */
function sameTabs(
  a: readonly PanelStripTab[] | undefined,
  b: readonly PanelStripTab[] | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((tab, index) => tab === b[index]);
}
