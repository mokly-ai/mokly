/**
 * The host's tabs of the right panel, under the
 * [host tab](../../../../docs/protocol/mokly-viewer-api.md#host-tab) rules:
 * the panel lists them after Browse, Inspect and Changes, in the host's
 * order, and the dock names the current one, as the panel takes its width.
 * The shell passes each tab's content to the panel and never reads it. A
 * host's value names a tab of the panel: `browse`, `inspect`, `changes`, or
 * a host tab's `id`. Any other value names Inspect. The shell's tab of the
 * panel is the host's value itself.
 */

import { createContext, useContext, useEffect, useRef } from "react";
import type { ReactNode } from "react";

import type { PanelStripTab, PanelTab } from "@mokly/ui/panel-tabs";

import type { ViewerHostTab, ViewerPanelTab } from "../host/types.js";

/** The host's tabs that the panel lists; none for a panel without them. */
const HostTabsContext = createContext<readonly ViewerHostTab[]>([]);

/** Give the shell below the host's tabs of the right panel. */
export function HostTabsProvider({
  children,
  tabs,
}: {
  children: ReactNode;
  /** The host's tabs that the panel lists, each `id` once. */
  tabs: readonly ViewerHostTab[];
}) {
  return <HostTabsContext value={tabs}>{children}</HostTabsContext>;
}

/** The host's tabs of the right panel, in the strip's order. */
export function useHostTabs(): readonly ViewerHostTab[] {
  return useContext(HostTabsContext);
}

/** Whether a tab of the panel is one that the shell fills. */
export function isShellTab(tab: PanelStripTab): tab is PanelTab {
  return tab === "browse" || tab === "inspect" || tab === "changes";
}

/**
 * The host's tabs that the panel lists, and the ids of those that it leaves
 * out: a tab whose `id` is a shell tab's or an earlier host tab's.
 */
export function hostTabList(tabs: readonly ViewerHostTab[] | undefined): {
  kept: readonly ViewerHostTab[];
  leftOut: readonly string[];
} {
  const kept: ViewerHostTab[] = [];
  const leftOut = new Set<string>();
  const ids = new Set<string>();
  for (const tab of tabs ?? []) {
    if (isShellTab(tab.id) || ids.has(tab.id)) leftOut.add(tab.id);
    else {
      ids.add(tab.id);
      kept.push(tab);
    }
  }
  return { kept, leftOut: [...leftOut] };
}

/** The console warning for a host tab that the panel leaves out. */
function leftOutWarning(id: string): string {
  return `Mokly viewer: the host tab "${id}" is left out, because an earlier tab of the right panel has this id.`;
}

/**
 * Write one browser console warning for each host tab `id` that the panel
 * leaves out, in every build, once for each `id` while the viewer stays
 * mounted.
 */
export function useLeftOutWarnings(
  tabs: readonly ViewerHostTab[] | undefined,
): void {
  const warned = useRef(new Set<string>());
  useEffect(() => {
    for (const id of hostTabList(tabs).leftOut) {
      if (warned.current.has(id)) continue;
      warned.current.add(id);
      console.warn(leftOutWarning(id));
    }
  }, [tabs]);
}

/** The host tab that `tab` names, or nothing for a shell tab. */
export function hostTabOf(
  tab: PanelStripTab | undefined,
  tabs: readonly ViewerHostTab[],
): ViewerHostTab | undefined {
  return tab === undefined || isShellTab(tab)
    ? undefined
    : tabs.find(({ id }) => id === tab);
}

/**
 * The tab of the panel that a host's value names. The panel's own names
 * come first, and a value that names no tab names Inspect.
 */
export function panelTabOf(
  value: ViewerPanelTab,
  tabs: readonly ViewerHostTab[],
): PanelStripTab {
  if (isShellTab(value)) return value;
  return hostTabOf(value, tabs) === undefined ? "inspect" : value;
}

/**
 * The right panel's width while `tab` is the panel's tab: the host tab's
 * `width` while a host tab is current, where it is a positive finite
 * number. Otherwise nothing, and the panel keeps its own width.
 */
export function hostTabWidth(
  tab: PanelStripTab,
  tabs: readonly ViewerHostTab[],
): number | undefined {
  const width = hostTabOf(tab, tabs)?.width;
  return width !== undefined && Number.isFinite(width) && width > 0
    ? width
    : undefined;
}

/**
 * The height that the host asks of the right panel's sheet while `tab` is
 * the panel's tab: the host tab's `sheetHeight` while a host tab is current.
 * Otherwise nothing, and the sheet keeps its own height.
 */
export function hostTabSheetHeight(
  tab: PanelStripTab,
  tabs: readonly ViewerHostTab[],
): ViewerHostTab["sheetHeight"] {
  return hostTabOf(tab, tabs)?.sheetHeight;
}

/** The characters that a host tab's element id part keeps as they are. */
const KEPT_IN_KEY = /[A-Za-z0-9_.-]/;

/**
 * The element id part of a tab of the panel: a shell tab's name, or the
 * host tab's `id` in a form that an element id and an id reference can hold.
 * The `id` is escaped by UTF-16 code unit: ASCII letters, digits, `-`, `_`
 * and `.` stay, and each other code unit becomes `%` and four hex digits.
 * No step reads the text as UTF-8, so every string escapes, also one with
 * an unmatched surrogate. The result is ASCII with no white space, and two
 * different `id`s give two different results.
 */
export function panelTabKey(tab: PanelStripTab): string {
  if (isShellTab(tab)) return tab;
  let key = "host-";
  for (let index = 0; index < tab.length; index += 1) {
    const unit = tab.charAt(index);
    key += KEPT_IN_KEY.test(unit)
      ? unit
      : `%${tab.charCodeAt(index).toString(16).padStart(4, "0")}`;
  }
  return key;
}

/** The name of a host tab's slot container in the shell's registry. */
export function hostTabSlot(id: string): `hostTab:${string}` {
  return `hostTab:${id}`;
}
