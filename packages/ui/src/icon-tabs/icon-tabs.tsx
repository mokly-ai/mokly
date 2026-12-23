/**
 * A small tab list of icons on a strip, such as Detail and Props of the
 * Selection section: each tab shows its glyph, and its label names it to
 * assistive technology and in its tooltip. ArrowLeft and ArrowRight select
 * the tab before and after and wrap, and Home and End select the first and
 * the last; focus follows, and each key passes a tab that is off. In a
 * static depiction that runs no script, the tabs are links or pictures of
 * themselves in a group of the same name.
 */

import type { KeyboardEvent } from "react";

import { CanvasIcon, type CanvasIconName } from "../icons/canvas-icons.js";
import { keyedTab } from "../panel-tabs/tab-keys.js";

/** One tab: its id, its glyph, and the label that names it. */
export interface IconTabItem<Id extends string = string> {
  /** Whether the tab has nothing to show, which dims it and turns it off. */
  disabled?: boolean | undefined;
  /** The address that the tab of a static depiction opens. */
  href?: string | undefined;
  icon: CanvasIconName;
  id: Id;
  label: string;
}

interface IconTabsProps<Id extends string> {
  /**
   * Whether the tabs are tab buttons, as they are by default. A static
   * depiction that runs no script sets `false`.
   */
  interactive?: boolean | undefined;
  /** The tab list's accessible name. */
  label: string;
  /** Receives each tab that the reader chooses. */
  onSelect?: ((tab: Id) => void) | undefined;
  /** The id of the panel that each tab controls. */
  panelId(tab: Id): string;
  selected: Id;
  /** The id of each tab, which names its panel. */
  tabId(tab: Id): string;
  tabs: readonly IconTabItem<Id>[];
}

/** The tabs of a static depiction, as links or pictures of themselves. */
function StaticIconTabs<Id extends string>({
  label,
  selected,
  tabId,
  tabs,
}: IconTabsProps<Id>) {
  return (
    <div aria-label={label} className="mbk-icon-tabs mbk-reset" role="group">
      {tabs.map((tab) => {
        const shared = {
          "aria-current": tab.id === selected ? ("true" as const) : undefined,
          "aria-label": tab.label,
          className: "mbk-icon-tab mbk-reset",
          "data-icon-tab": tab.id,
          id: tabId(tab.id),
          title: tab.label,
        };
        const glyph = <CanvasIcon name={tab.icon} size={15} />;
        return tab.href === undefined || tab.disabled ? (
          <span
            {...shared}
            data-icon-tab-off={tab.disabled ? "" : undefined}
            key={tab.id}
            role="img"
          >
            {glyph}
          </span>
        ) : (
          <a {...shared} href={tab.href} key={tab.id}>
            {glyph}
          </a>
        );
      })}
    </div>
  );
}

export function IconTabs<Id extends string>(props: IconTabsProps<Id>) {
  const { label, onSelect, panelId, selected, tabId, tabs } = props;
  if (props.interactive === false) return <StaticIconTabs {...props} />;
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const on = tabs.filter((tab) => !tab.disabled);
    const index = on.findIndex(({ id }) => id === selected);
    const nextIndex = keyedTab(event.key, index, on.length);
    const next = nextIndex === undefined ? undefined : on[nextIndex];
    // The one tab that is on keeps the host's choice as it is.
    if (!next || next.id === selected) return;
    event.preventDefault();
    onSelect?.(next.id);
    const buttons =
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[tabs.indexOf(next)]?.focus();
  };
  return (
    <div
      aria-label={label}
      className="mbk-icon-tabs mbk-reset"
      onKeyDown={keyDown}
      role="tablist"
    >
      {tabs.map((tab) => {
        const chosen = tab.id === selected;
        return (
          <button
            aria-controls={panelId(tab.id)}
            aria-label={tab.label}
            aria-selected={chosen}
            className="mbk-icon-tab mbk-reset"
            data-icon-tab={tab.id}
            data-icon-tab-off={tab.disabled ? "" : undefined}
            disabled={tab.disabled}
            id={tabId(tab.id)}
            key={tab.id}
            onClick={() => onSelect?.(tab.id)}
            role="tab"
            tabIndex={chosen ? 0 : -1}
            title={tab.label}
            type="button"
          >
            <CanvasIcon name={tab.icon} size={15} />
          </button>
        );
      })}
    </div>
  );
}
