/**
 * The right panel's tab strip: text tabs on the panel head's hairline, a tab
 * list named `Panel`. The selected tab is ink at weight 600 over a 2px signal
 * rule, and every label keeps the width of its bold form, so a change of tab
 * moves nothing. ArrowLeft and ArrowRight select the tab before and after
 * and wrap, and Home and End select the first and the last tab; focus
 * follows. The host holds the selected tab and receives each choice, and it
 * can hold a ref of the selected tab's button, such as to move focus there.
 * In a static depiction that runs no script, the strip is a group named
 * `Panel` whose tabs are pictures of themselves, and the selected one is
 * current. Besides Browse, Inspect and Changes, the strip can list a host's
 * own tabs, each of whose bodies holds the host's content in a host slot.
 * Tabs that pass the strip's width scroll sideways with no scroll bar, under
 * a fade at each edge past which tabs stand, and never shrink or wrap.
 */

import { useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";

import { HostSlot } from "../embedded-layout/host-slot.js";

import { useStripScroll } from "./strip-scroll.js";

/** A tab of the right panel that the shell fills: Browse, Inspect or Changes. */
export type PanelTab = "browse" | "changes" | "inspect";

/**
 * A tab that the strip can list: Browse, Inspect, Changes, or the id of a
 * tab that a host adds, whose body holds the host's content. A host's id is
 * free text, and the host gives each tab an id of its own.
 */
export type PanelStripTab = string;

/** One tab of the strip: its name and its label. */
export interface PanelTabItem {
  id: PanelStripTab;
  label: string;
}

/** The keys that move between the tabs. */
const KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/** The index of the tab that a key names, from the index of the focused one. */
function keyedIndex(key: string, index: number, count: number): number {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return (index + (key === "ArrowRight" ? 1 : count - 1)) % count;
}

/** A tab's label, which keeps the width of its bold form. */
function TabLabel({ label }: { label: string }) {
  return (
    <span className="mbk-panel-tab-label mbk-reset" data-text={label}>
      {label}
    </span>
  );
}

/**
 * The strip of a static depiction: each tab is a picture of itself, named
 * by the tab, with no tab stop and no pointer. The picture keeps the tab's
 * id, so the body that the selected tab shows keeps its name.
 */
function StaticTabs({
  label,
  selected,
  tabId,
  tabs,
}: {
  label: string;
  selected: PanelStripTab;
  tabId(tab: PanelStripTab): string;
  tabs: readonly PanelTabItem[];
}) {
  return (
    <div aria-label={label} className="mbk-panel-tabs mbk-reset" role="group">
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
          <TabLabel label={tab.label} />
        </span>
      ))}
    </div>
  );
}

/**
 * The strip of a page that runs script: a tab list of tab buttons, which
 * scrolls sideways to show the selected tab whole.
 */
function InteractiveTabs({
  label,
  onSelect,
  panelId,
  selected,
  selectedRef,
  tabId,
  tabs,
}: {
  label: string;
  onSelect(tab: PanelStripTab): void;
  panelId(tab: PanelStripTab): string;
  selected: PanelStripTab;
  selectedRef?: Ref<HTMLButtonElement> | undefined;
  tabId(tab: PanelStripTab): string;
  tabs: readonly PanelTabItem[];
}) {
  const strip = useRef<HTMLDivElement>(null);
  useStripScroll(
    strip,
    selected,
    JSON.stringify(tabs.map(({ id, label: name }) => [id, name])),
  );
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!KEYS.has(event.key)) return;
    const index = tabs.findIndex(({ id }) => id === selected);
    const nextIndex = keyedIndex(event.key, Math.max(index, 0), tabs.length);
    const next = tabs[nextIndex];
    if (!next) return;
    event.preventDefault();
    onSelect(next.id);
    // The next tab's button stands at its place in the tab list that heard
    // the key, whatever its id holds.
    const buttons =
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[nextIndex]?.focus();
  };
  return (
    <div
      aria-label={label}
      className="mbk-panel-tabs mbk-reset"
      onKeyDown={keyDown}
      ref={strip}
      role="tablist"
    >
      {tabs.map((tab) => {
        const chosen = tab.id === selected;
        return (
          <button
            aria-controls={panelId(tab.id)}
            aria-selected={chosen}
            className="mbk-panel-tab mbk-reset"
            data-panel-tab={tab.id}
            id={tabId(tab.id)}
            key={tab.id}
            onClick={() => onSelect(tab.id)}
            ref={chosen ? selectedRef : undefined}
            role="tab"
            tabIndex={chosen ? 0 : -1}
            type="button"
          >
            <TabLabel label={tab.label} />
          </button>
        );
      })}
    </div>
  );
}

export function PanelTabs({
  interactive = true,
  label = "Panel",
  onSelect,
  panelId,
  selected,
  selectedRef,
  tabId,
  tabs,
}: {
  /**
   * Whether the tabs are tab buttons, as they are by default. A static
   * depiction that runs no script sets `false`, which draws each tab as a
   * picture of itself, the selected one marked as the current one.
   */
  interactive?: boolean;
  /** The tab list's accessible name. */
  label?: string;
  /** Receives each tab that the reader chooses. */
  onSelect(tab: PanelStripTab): void;
  /** The id of the panel that each tab controls. */
  panelId(tab: PanelStripTab): string;
  selected: PanelStripTab;
  /** Receives the button of the selected tab. */
  selectedRef?: Ref<HTMLButtonElement> | undefined;
  /** The id of each tab, which names the panel through `aria-labelledby`. */
  tabId(tab: PanelStripTab): string;
  /** The tabs in the strip's order, such as Browse, Inspect, Changes and the host's. */
  tabs: readonly PanelTabItem[];
}) {
  return interactive ? (
    <InteractiveTabs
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
 * The body of one tab: the tab panel that its tab names, which a host
 * scrolls with its panel. A host keeps the body of a tab that is not
 * selected mounted and hidden, so its content keeps its state.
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
  return (
    <div
      aria-labelledby={labelledBy}
      className="mbk-panel-tab-body mbk-reset"
      hidden={hidden}
      id={id}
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
