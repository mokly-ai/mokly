import { Fragment, useId, useState } from "react";
import type { ReactNode } from "react";

import { PanelKeys, usePanelClose } from "../panel";

import { rowElementId, useActiveRow } from "./active-row";
import type { RowTab } from "./active-row";
import type { PanelRow } from "./panel-rows";
import { RefGroup, RefOptions } from "./ref-group";
import { SwitcherSearch } from "./switcher-search";

/** One group of a searched list: its label over its rows. */
export interface ListGroup {
  /** The group's key, where two groups can have the same label. */
  id?: string;
  label: string;
  rows: PanelRow[];
  /** Whether the label is a name that a person wrote, which keeps its case. */
  name?: boolean;
  /** Whether only assistive technology reads the label, as History's pinned row's. */
  hidden?: boolean;
}

/** What the search field of a searched list says. */
export interface ListField {
  /** The field's name for assistive technology. */
  label?: string;
  placeholder?: string;
  /** Whether the field waits, disabled, until there is something to search. */
  disabled?: boolean;
}

/**
 * Open the active row: a row that leads somewhere is followed as a press on
 * it is, or opens in a new tab with `new`; a row that chooses is chosen; and
 * the reader's own row closes the panel, because they are already there.
 */
function openRow(
  row: PanelRow | undefined,
  tab: RowTab,
  close: (() => void) | undefined,
): void {
  if (row === undefined) return;
  if (tab === "new") {
    // The browser opens the row's address in a tab of its own, and the
    // panel, the search's focus and the active row stay as they are. The
    // desktop shell loads a popup to one of its own addresses in its one
    // window, as it does for a Command-click on the row's link.
    if (row.href !== undefined) window.open(row.href, "_blank", "noopener");
    return;
  }
  if (row.current) close?.();
  else if (row.onChoose) row.onChoose();
  else if (row.onFollow) row.onFollow();
  else if (row.href !== undefined) window.location.assign(row.href);
}

/**
 * A panel body whose search leads it and keeps the keyboard, as the
 * switcher's does: the search in the panel's bar, the shown groups' rows as
 * the options of one listbox that the search controls, and the key strip.
 * The active row is `start` until the reader moves or edits, also when that
 * row arrives after the panel opened. Each edit of the search makes the first
 * match active, the arrows move it through every listed row, across the
 * groups, and Enter opens it. Enter with Meta or Control opens a row that
 * leads somewhere in a new tab, and leaves the panel as it is. The strip
 * names Move and Open only while a row is active.
 *
 * `children` draws the body from the listbox, which it places, such as
 * under a note, or in place of which it draws a state.
 *
 * `drawGroup` draws each group itself, around the group's options, for groups
 * whose head holds a control, such as the projects panel's workspaces. A
 * listbox may hold only options and their groups, so it then owns the options'
 * groups by their ids, and the heads stand outside it. A group without rows is
 * drawn too, with no options.
 */
export function SearchList<Group extends ListGroup>({
  field = {},
  query,
  onQuery,
  groups,
  start,
  listName,
  drawGroup,
  children,
}: {
  field?: ListField;
  query: string;
  onQuery: (next: string) => void;
  /** The shown groups, in their order, which is the order the keys move. */
  groups: readonly Group[];
  start?: string;
  /** What the listbox holds, which names it. */
  listName: string;
  drawGroup?: (group: Group, options: ReactNode) => ReactNode;
  children: (list: { listbox: ReactNode; rows: number }) => ReactNode;
}) {
  const [searchFocused, setSearchFocused] = useState(false);
  const close = usePanelClose();
  const listId = useId();
  const shown = groups.filter((group) => group.rows.length > 0);
  const rows = shown.flatMap((group) => group.rows);
  const { active, step } = useActiveRow(
    rows.map((row) => row.id),
    query,
    start,
  );
  // The active row draws the focus, and the search names it, only while the
  // search holds the focus, so the panel never shows two focus indicators.
  const shownActive = searchFocused ? active : undefined;
  const open = (tab: RowTab) =>
    openRow(
      rows.find((row) => row.id === active),
      tab,
      close,
    );
  const groupKey = (group: Group) => group.id ?? group.label;
  const groupId = (group: Group) =>
    rowElementId(listId + "group:", groupKey(group));
  const before = (index: number) =>
    groups.slice(0, index).flatMap((above) => above.rows).length;
  const listbox = drawGroup ? (
    <div className="fo-panel-stack">
      <div
        className="fo-sr-only"
        role="listbox"
        id={listId}
        aria-label={listName}
        aria-owns={shown.map(groupId).join(" ") || undefined}
      />
      {groups.map((group, index) => (
        <Fragment key={groupKey(group)}>
          {drawGroup(
            group,
            group.rows.length > 0 && (
              <RefOptions
                group={{ id: groupId(group), label: group.label }}
                rows={group.rows}
                listId={listId}
                before={before(index)}
                active={shownActive}
              />
            ),
          )}
        </Fragment>
      ))}
    </div>
  ) : (
    // The listbox that the search controls holds the groups and nothing
    // else. It lays them out as the panel's stack does.
    <div
      className="fo-panel-stack"
      role="listbox"
      id={listId}
      aria-label={listName}
    >
      {groups.map((group, index) => (
        <RefGroup
          key={groupKey(group)}
          label={group.label}
          name={group.name}
          hidden={group.hidden}
          rows={group.rows}
          listId={listId}
          before={before(index)}
          active={shownActive}
        />
      ))}
    </div>
  );
  return (
    <div className="fo-panel-stack">
      <PanelKeys rowActive={shownActive !== undefined} />
      <SwitcherSearch
        label={field.label}
        placeholder={field.placeholder}
        value={query}
        onChange={onQuery}
        disabled={field.disabled ?? false}
        combobox={{
          controls: listId,
          open: rows.length > 0,
          activeDescendant:
            shownActive === undefined
              ? undefined
              : rowElementId(listId, shownActive),
        }}
        onFocusChange={setSearchFocused}
        onStep={step}
        onOpen={open}
      />
      {children({ listbox, rows: rows.length })}
    </div>
  );
}
