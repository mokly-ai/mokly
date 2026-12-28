/**
 * The tabs of the right panel's strip: the tab list of a page that runs
 * script, whose keys select the tab before and after, or the first and the
 * last, and the pictures of the tabs in a static depiction. Each label keeps
 * the width of its bold form.
 */

import { useRef, type KeyboardEvent, type Ref } from "react";

import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

import type { PanelStripTab, PanelTabItem } from "./panel-tabs.js";
import { useStripScroll } from "./strip-scroll.js";
import { keyedTab } from "./tab-keys.js";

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
export function StaticTabs({
  label,
  selected,
  tabId,
  tabs,
}: {
  label: string;
  selected: PanelStripTab;
  tabId(tab: PanelStripTab): string;
  tabs: readonly PanelTabItem<PanelStripTab>[];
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
 * The hints of one tab: the part's, or for a tab with its own `keyNames`,
 * such as a host's tab, those names with the part's platform and switch.
 */
function tabHints(
  keyHints: KeyHints<PanelStripTab> | undefined,
  tab: PanelTabItem<PanelStripTab>,
): KeyHints<PanelStripTab> | undefined {
  if (tab.keyNames === undefined) return keyHints;
  const keys: Partial<Record<PanelStripTab, readonly string[]>> = {};
  keys[tab.id] = tab.keyNames;
  return {
    keys,
    platform: keyHints?.platform ?? "apple",
    singleKeys: keyHints?.singleKeys ?? true,
  };
}

/** One tab button, with its key tooltip below it. */
function TabButton({
  chosen,
  keyHints,
  onKeyDown,
  onSelect,
  panelId,
  selectedRef,
  tab,
  tabId,
}: {
  chosen: boolean;
  keyHints: KeyHints<PanelStripTab> | undefined;
  onKeyDown(event: KeyboardEvent): void;
  onSelect(tab: PanelStripTab): void;
  panelId(tab: PanelStripTab): string;
  selectedRef: Ref<HTMLButtonElement> | undefined;
  tab: PanelTabItem<PanelStripTab>;
  tabId(tab: PanelStripTab): string;
}) {
  const hint = useKeyTooltip({
    control: tab.id,
    keyHints: tabHints(keyHints, tab),
    label: tab.label,
    named: true,
    side: "below",
  });
  return (
    <>
      <button
        {...hint.anchor}
        aria-controls={panelId(tab.id)}
        aria-keyshortcuts={hint.keyShortcuts}
        aria-selected={chosen}
        className="mbk-panel-tab mbk-reset"
        data-panel-tab={tab.id}
        id={tabId(tab.id)}
        onClick={() => onSelect(tab.id)}
        onKeyDown={onKeyDown}
        ref={chosen ? selectedRef : undefined}
        role="tab"
        tabIndex={chosen ? 0 : -1}
        type="button"
      >
        <TabLabel label={tab.label} />
      </button>
      {hint.tooltip}
    </>
  );
}

/**
 * The strip of a page that runs script: a tab list of tab buttons, which
 * scrolls sideways to show the selected tab whole, and the tab that a key
 * focuses.
 */
export function InteractiveTabs({
  keyHints,
  label,
  onSelect,
  panelId,
  selected,
  selectedRef,
  tabId,
  tabs,
}: {
  keyHints?: KeyHints<PanelStripTab> | undefined;
  label: string;
  onSelect(tab: PanelStripTab): void;
  panelId(tab: PanelStripTab): string;
  selected: PanelStripTab;
  selectedRef?: Ref<HTMLButtonElement> | undefined;
  tabId(tab: PanelStripTab): string;
  tabs: readonly PanelTabItem<PanelStripTab>[];
}) {
  const strip = useRef<HTMLDivElement>(null);
  const reveal = useStripScroll(
    strip,
    selected,
    JSON.stringify(tabs.map(({ id, label: name }) => [id, name])),
  );
  // A key starts from the tab that hears it, which holds the focus, because
  // the host can keep another tab selected.
  const keyDown = (event: KeyboardEvent, index: number) => {
    const list = strip.current;
    if (!list) return;
    const nextIndex = keyedTab(
      event.key,
      index,
      tabs.length,
      getComputedStyle(list).direction === "rtl",
    );
    const next = nextIndex === undefined ? undefined : tabs[nextIndex];
    if (nextIndex === undefined || !next) return;
    event.preventDefault();
    // The next tab's button stands at its place in the strip, whatever its
    // id holds. The host can change the tabs while it hears the choice.
    const button =
      list.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex];
    onSelect(next.id);
    if (!button) return;
    // The browser's own scroll to the button can pass the least distance.
    button.focus({ preventScroll: true });
    reveal(button);
  };
  return (
    <div
      aria-label={label}
      className="mbk-panel-tabs mbk-reset"
      ref={strip}
      role="tablist"
    >
      {tabs.map((tab, index) => (
        <TabButton
          chosen={tab.id === selected}
          key={tab.id}
          keyHints={keyHints}
          onKeyDown={(event) => keyDown(event, index)}
          onSelect={onSelect}
          panelId={panelId}
          selectedRef={selectedRef}
          tab={tab}
          tabId={tabId}
        />
      ))}
    </div>
  );
}
