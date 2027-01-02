/**
 * The right panel's tab strip: text tabs on the panel head's hairline, a tab
 * list named `Panel`. The selected tab is ink at weight 600 over a 2px signal
 * rule, and every label keeps the width of its bold form, so a change of tab
 * moves nothing. ArrowLeft and ArrowRight select the tab on their side of
 * the focused one and wrap, and Home and End select the first and the last
 * tab; focus follows. The host holds the selected tab and receives each choice, and it
 * can hold a ref of the selected tab's button, such as to move focus there.
 * In a static depiction that runs no script, the strip is a group named
 * `Panel` whose tabs are pictures of themselves, and the selected one is
 * current. Besides Browse and Inspect, the strip can list a host's
 * own tabs, each of whose bodies holds the host's content in a host slot.
 * Tabs that pass the strip's width scroll sideways with no scroll bar, under
 * a fade at each edge past which tabs stand, and never shrink or wrap. A tab
 * with a key names it in `aria-keyshortcuts` and in its key tooltip.
 */

import {
  useLayoutEffect,
  useRef,
  type JSX,
  type ReactNode,
  type Ref,
} from "react";

import { HostSlot } from "../embedded-layout/host-slot.js";
import type { KeyHints } from "../key-tooltip/key-tooltip.js";

import { InteractiveTabs, StaticTabs } from "./strip-tabs.js";

/** A tab of the right panel that the shell fills: Browse or Inspect. */
export type PanelTab = "browse" | "inspect";

/**
 * A tab that the strip can list: Browse, Inspect, or the id of a
 * tab that a host adds, whose body holds the host's content. A host's id is
 * free text, and the host gives each tab an id of its own.
 */
export type PanelStripTab = string;

/**
 * One tab of the strip: its name and its label. `Id` is the type of the
 * strip's names: Browse and Inspect by default, or a host's union
 * that adds the ids of its own tabs, such as `PanelTab | "notes"`.
 */
export interface PanelTabItem<Id extends PanelStripTab = PanelTab> {
  id: Id;
  label: string;
  /** The tab's shortcuts. The tooltip shows the first and `aria-keyshortcuts` names all. */
  keyNames?: readonly string[];
}

/**
 * The props of a strip whose tabs `Id` names, in the shape of the released
 * strip of Browse and Inspect. Each callback is a method, as in the
 * released strip, so a released host's callback that takes only some of the
 * tabs still fits, such as an `onSelect` for only Browse.
 */
interface PanelTabsProps<Id extends PanelStripTab = PanelTab> {
  /**
   * Whether the tabs are tab buttons, as they are by default. A static
   * depiction that runs no script sets `false`, which draws each tab as a
   * picture of itself, the selected one marked as the current one.
   */
  interactive?: boolean;
  /** The keys of the tabs by their ids, which their tooltips name. */
  keyHints?: KeyHints<PanelStripTab> | undefined;
  /** The tab list's accessible name. */
  label?: string;
  /** Receives each tab that the reader chooses. */
  onSelect(tab: Id): void;
  /** The id of the panel that each tab controls. */
  panelId(tab: Id): string;
  selected: Id;
  /** Receives the button of the selected tab. */
  selectedRef?: Ref<HTMLButtonElement> | undefined;
  /** The id of each tab, which names the panel through `aria-labelledby`. */
  tabId(tab: Id): string;
  /** The tabs in the strip's order, such as Browse, Inspect and the host's. */
  tabs: readonly PanelTabItem<Id>[];
}

// Not the built-in `NoInfer`, which needs TypeScript 5.4: a compiler before
// it cannot read a published declaration that names it.
/** `T`, in a form from which TypeScript infers no type argument. */
type Uninferred<T> = [T][T extends unknown ? 0 : never];

/**
 * The props of a strip whose tabs `Id` names: Browse and Inspect,
 * or a host's union with its own tabs. `selected` and `tabs` set `Id`, and
 * the callbacks take no part in that choice, so a host's setter of its own
 * tab state fits `onSelect` as it is. Each callback is a function property,
 * so it must take every tab that `Id` names, as the strip gives each one to
 * it.
 */
type PanelStripProps<Id extends PanelStripTab> = Omit<
  PanelTabsProps<Id>,
  "onSelect" | "panelId" | "tabId"
> & {
  /** Receives each tab that the reader chooses. */
  onSelect: (tab: Uninferred<Id>) => void;
  /** The id of the panel that each tab controls. */
  panelId: (tab: Uninferred<Id>) => string;
  /** The id of each tab, which names the panel through `aria-labelledby`. */
  tabId: (tab: Uninferred<Id>) => string;
};

/**
 * The strip of the tabs that `Id` names: Browse and Inspect, or a
 * host's union with its own tabs, which `selected` and `tabs` set.
 */
export function PanelTabs<Id extends PanelStripTab = PanelTab>(
  props: PanelStripProps<Id>,
): JSX.Element;
/**
 * The strip of Browse and Inspect, with the callbacks of the
 * released strip. As the last signature, it gives the props that
 * `ComponentProps<typeof PanelTabs>` reads.
 */
export function PanelTabs(props: PanelTabsProps): JSX.Element;
export function PanelTabs({
  interactive = true,
  keyHints,
  label = "Panel",
  onSelect,
  panelId,
  selected,
  selectedRef,
  tabId,
  tabs,
}: PanelTabsProps<PanelStripTab>) {
  return interactive ? (
    <InteractiveTabs
      keyHints={keyHints}
      label={label}
      onSelect={onSelect}
      panelId={panelId}
      selected={selected}
      selectedRef={selectedRef}
      tabId={tabId}
      tabs={tabs}
    />
  ) : (
    <StaticTabs label={label} selected={selected} tabId={tabId} tabs={tabs} />
  );
}

/**
 * The body of one tab: the tab panel that its tab names, which fills the
 * body of a `FloatingPanel` and scrolls apart from the other tabs. A host
 * keeps the body of a tab that is not selected mounted and hidden, so its
 * content keeps its state and the tab its scroll place. A body that mounts
 * hidden starts at its top when it first shows.
 */
export function PanelTabBody({
  children,
  hidden = false,
  id,
  labelledBy,
}: {
  children?: ReactNode;
  /** Whether the tab is not selected, which hides its body. */
  hidden?: boolean | undefined;
  id: string;
  /** The id of the body's tab. */
  labelledBy: string;
}) {
  const body = useRef<HTMLDivElement>(null);
  const unseen = useRef(hidden);
  useLayoutEffect(() => {
    if (hidden || !unseen.current) return;
    unseen.current = false;
    // Firefox gives a box the scroll place of an earlier one that stood at
    // the same position in the document, such as the last entry's tab body.
    if (body.current) body.current.scrollTop = 0;
  }, [hidden]);
  return (
    <div
      aria-labelledby={labelledBy}
      className="mbk-panel-tab-body mbk-reset"
      hidden={hidden}
      id={id}
      ref={body}
      role="tabpanel"
    >
      {children}
    </div>
  );
}

/**
 * The body of one of a host's tabs: the tab panel that the tab names, and in
 * it a `hostTab` container of `HostSlot`, which holds the host's content.
 * Each host tab has its own body and container, which its tab panel's name
 * tells apart. The container carries no reset class, because the content stays
 * the host's. The body and the container fill the panel's body, so the
 * host's content can fill the panel and scroll its own parts, and content
 * taller than the panel scrolls the container. A host keeps the body
 * mounted and hidden while another tab is selected, as for every tab.
 */
export function PanelHostTabBody({
  children,
  hidden = false,
  id,
  labelledBy,
  slotRef,
}: {
  /** The host's content. */
  children?: ReactNode;
  /** Whether the tab is not selected, which hides its body. */
  hidden?: boolean | undefined;
  id: string;
  /** The id of the body's tab. */
  labelledBy: string;
  /** Receives the slot's container, so the host can tell its content apart. */
  slotRef?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <div
      aria-labelledby={labelledBy}
      className="mbk-panel-tab-body mbk-panel-host-body mbk-reset"
      hidden={hidden}
      id={id}
      role="tabpanel"
    >
      <HostSlot name="hostTab" ref={slotRef}>
        {children}
      </HostSlot>
    </div>
  );
}
