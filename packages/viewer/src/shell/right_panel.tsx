/**
 * The right panel of the routed entry: it floats over the canvas's right
 * edge, or opens as the panel's sheet in the compact layout. Its head is the
 * tab strip: Browse always, Inspect where the entry has something to
 * inspect, Changes where the entry has it, and last the host's tabs that the
 * host gives, in the host's order. Its body shows the selected tab's content
 * while the strip stays. The store holds the selected tab, which survives
 * in-shell navigation to an entry that has it; once the shell knows that an
 * entry lacks the selected tab, Browse is selected. The panel tells the store
 * which tab it shows, so the dock names that tab, and it tells the frame
 * registry, whose element reads and frame Inspect state follow Inspect and
 * each host tab, where a click selects as in Inspect, and whose highlights
 * only draw while the Browse tab shows. The bodies of the other tabs stay
 * mounted and hidden, so their folded sections, their fields and the host's
 * content keep their state. The left-edge separator resizes the panel, and
 * every tab, also a host tab, shares the one width.
 */

import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
  type PanelStripTab,
  type PanelTab,
  type PanelTabItem,
} from "@mokly/ui/panel-tabs";

import type { ViewerHostTab } from "../host/types.js";

import { useCanvasLayout } from "./canvas_layout.js";
import { tabCanvasMode } from "./canvas_modes.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import {
  hostTabOf,
  hostTabSlot,
  panelTabKey,
  useHostTabs,
} from "./host_tab.js";
import { useShellIdentifierScope } from "./identifier_context.js";
import { useRightPanelResize } from "./panel_resize.js";
import { useShellRoot, type ShellElements } from "./root_context.js";
import { usePanelSheet } from "./sheets.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import { useHostKeys, useShellKeyHints } from "./shell_key_sheet.js";
import { useShellStore } from "./store_context.js";

const BROWSE: PanelTabItem = { id: "browse", label: "Browse" };
const INSPECT: PanelTabItem = { id: "inspect", label: "Inspect" };
const CHANGES: PanelTabItem = { id: "changes", label: "Changes" };

/** The commands of the shell's tabs, which the tabs name in their hints. */
const TAB_KEYS = {
  browse: "browse",
  changes: "changes",
  inspect: "inspect",
} as const;

/** The tabs that an entry has besides Browse, which every entry has. */
export interface EntryPanelTabs {
  changes: boolean;
  inspect: boolean;
}

/**
 * The tab that the panel shows: the store's, where the panel has it, and
 * Browse otherwise. The panel has each host tab that the host gives.
 */
function shownPanelTab(
  stored: PanelStripTab,
  offered: EntryPanelTabs,
  hostTabs: readonly ViewerHostTab[],
): PanelStripTab {
  if (stored === "inspect" || stored === "changes")
    return offered[stored] ? stored : "browse";
  return stored === "browse" || hostTabOf(stored, hostTabs) === undefined
    ? "browse"
    : stored;
}

/** The tab that the routed entry's panel shows, by the tabs that it has. */
export function useShownPanelTab(offered: EntryPanelTabs): PanelStripTab {
  const stored = useShellStore().state.panelTab;
  return shownPanelTab(stored, offered, useHostTabs());
}

function focusRoot(element: Element): Document | ShadowRoot {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root : element.ownerDocument;
}

interface PanelFocusProps {
  bodyId: string;
  children: ReactNode;
  elements: ShellElements | undefined;
  open: boolean;
  snapshot: RefObject<Element | null>;
}

/** Read focus before React can remove the old body or the dock. */
class PanelFocusSnapshot extends Component<PanelFocusProps> {
  override getSnapshotBeforeUpdate(previous: PanelFocusProps): Element | null {
    const { bodyId, elements, open } = this.props;
    if (!elements || (bodyId === previous.bodyId && open === previous.open))
      return null;
    const panel = elements.panel.current;
    if (!panel) return null;
    const root = focusRoot(panel);
    const active = root.activeElement;
    if (!active) return null;
    if (root.getElementById(previous.bodyId)?.contains(active)) return active;
    // CanvasDock gives a ref to its Catalogue button in the controls group.
    const dock = elements.dock.ref("catalogue").current?.parentElement;
    return open && !previous.open && dock?.contains(active) ? active : null;
  }

  override componentDidUpdate(
    _previous: PanelFocusProps,
    _state: unknown,
    active: Element | null,
  ): void {
    this.props.snapshot.current = active;
  }

  override render(): ReactNode {
    return this.props.children;
  }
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
  const hostTabs = useHostTabs();
  const hostKeys = useHostKeys();
  const identifier = useShellIdentifierScope();
  const elements = useShellRoot()?.elements;
  const offered = {
    changes: changes !== undefined,
    inspect: inspect !== undefined,
  };
  const stored = store.state.panelTab;
  const tab = shownPanelTab(stored, offered, hostTabs);
  // Each host tab follows Inspect's canvas rules, so it reads elements too.
  const selecting = tabCanvasMode(tab, offered.inspect) === "inspect";
  const registry = useOptionalShellFrameRegistry();
  const resize = useRightPanelResize();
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
  const tabId = (id: PanelStripTab) =>
    identifier(`mb-panel-tab-${panelTabKey(id)}`);
  const panelId = (id: PanelStripTab) =>
    identifier(`mb-panel-body-${panelTabKey(id)}`);
  const body = (id: PanelTab, content: ReactNode) => (
    <PanelTabBody hidden={tab !== id} id={panelId(id)} labelledBy={tabId(id)}>
      {content}
    </PanelTabBody>
  );
  const tabs: PanelTabItem<PanelStripTab>[] = [
    BROWSE,
    ...(offered.inspect ? [INSPECT] : []),
    ...(offered.changes ? [CHANGES] : []),
    ...hostTabs.map(({ id, label }) => ({
      id,
      label,
      keyNames: hostKeys.flatMap(({ tab, keys: [key] }) =>
        tab === id ? [key.name] : [],
      ),
    })),
  ];
  const compact = !useCanvasLayout();
  const sheet = usePanelSheet(tab);
  const focusBeforeChange = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const before = focusBeforeChange.current;
    focusBeforeChange.current = null;
    const selected = elements?.panelTab.current;
    if (!before || !selected?.getClientRects().length) return;
    const doc = selected.ownerDocument;
    const active = focusRoot(selected).activeElement ?? doc.activeElement;
    if (active && active !== before && active !== doc.body) return;
    // A browser can keep activeElement on a hidden control until paint.
    if (before.getClientRects().length === 0)
      selected.focus({ preventScroll: true });
  }, [elements, sheet.open, tab]);
  const choose = (next: PanelStripTab) => store.choosePanelTab(next);
  const chooseByKey = (next: PanelTab): boolean => {
    if (!tabs.some(({ id }) => id === next)) return false;
    choose(next);
    if (compact && !sheet.open) store.setSheet("panel");
    return true;
  };
  const tabKeys = useShellKeyHints(TAB_KEYS);
  useShellKeyAction("browse", () => chooseByKey("browse"));
  useShellKeyAction("inspect", () => chooseByKey("inspect"));
  useShellKeyAction("changes", () => chooseByKey("changes"));
  useShellKeyAction(
    "offersHostTab",
    (id) => hostTabOf(id, hostTabs) !== undefined,
  );
  const panel = (
    <FloatingPanel
      head={
        <PanelTabs
          keyHints={tabKeys}
          onSelect={choose}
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
      sheet={sheet}
      side="right"
    >
      {body("browse", browse)}
      {offered.inspect ? body("inspect", inspect) : null}
      {offered.changes ? body("changes", changes) : null}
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
  return (
    <PanelFocusSnapshot
      bodyId={panelId(tab)}
      elements={elements}
      open={sheet.open}
      snapshot={focusBeforeChange}
    >
      {panel}
    </PanelFocusSnapshot>
  );
}
