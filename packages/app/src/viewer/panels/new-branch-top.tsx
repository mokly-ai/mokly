import {
  DropdownList,
  DropdownPortal,
  comboboxInputA11y,
  dropdownRowDomId,
  useComboboxNavigation,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import { Search } from "lucide-react-native";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import type { Resource } from "../../data/use-resource";

import { newBranchCopy } from "./new-branch-copy";
import type { StartRow } from "./start-from";

/**
 * The New branch dialog's top row: the branch control, which names the start
 * branch and opens the Start from list, then "→ new branch {name}", then the
 * project, as the catalogue's `agent-new-branch-top.tsx` draws it.
 */

/** The width of the Start from list, in px: a branch name with its detail. */
const listWidth = 330;

/** The tallest the Start from list grows before its rows scroll, in px. */
const listHeight = 320;

/** The rows of the list as the package's dropdown list takes them. */
function listEntries(
  rows: Resource<readonly StartRow[]>,
  start: string | undefined,
  onPick: (name: string) => void,
): DropdownListEntry[] {
  if (rows.status === "loading")
    return [{ id: "reading", label: newBranchCopy.reading, type: "section" }];
  if (rows.status === "error")
    return [{ id: "failed", label: newBranchCopy.readFailed, type: "section" }];
  if (rows.value.length === 0)
    return [{ id: "none", label: newBranchCopy.noMatches, type: "section" }];
  return rows.value.map((row) => ({
    id: row.name,
    label: row.name,
    secondary: row.detail,
    type: "item",
    selected: row.name === start,
    onPress: () => onPick(row.name),
  }));
}

/**
 * The Start from list, open beneath the branch control in the package's
 * dropdown surface: its search field, which searches through the start
 * branches route, then the rows, the picked one checked. A read that failed
 * offers Try again beneath the list.
 */
function StartFromList({
  anchor,
  open,
  onClose,
  rows,
  start,
  onPick,
  query,
  onQuery,
  onRetry,
}: {
  anchor: RefObject<View | null>;
  open: boolean;
  onClose: () => void;
  rows: Resource<readonly StartRow[]>;
  start: string | undefined;
  onPick: (name: string) => void;
  query: string;
  onQuery: (next: string) => void;
  onRetry: () => void;
}) {
  const listId = useId();
  const entries = useMemo(
    () => listEntries(rows, start, onPick),
    [rows, start, onPick],
  );
  const navigation = useComboboxNavigation({
    entries,
    onClose,
    onOpen: () => undefined,
    open,
  });
  return (
    <DropdownPortal
      anchorRef={anchor}
      minWidth={listWidth}
      maxWidth={listWidth}
      maxHeight={listHeight}
      onClose={onClose}
      open={open}
    >
      {(placement) => (
        <DropdownList
          label={newBranchCopy.startFrom}
          listId={listId}
          activeId={navigation.activeId}
          onActiveIdChange={navigation.setActiveId}
          highlightVariant="ringFill"
          maxHeight={placement.maxHeight}
          onClose={onClose}
          entries={entries}
          search={
            <InputFrame
              accessibilityLabel={newBranchCopy.search}
              placeholder={newBranchCopy.search}
              prefixIcon={Search}
              size="sm"
              value={query}
              onChangeText={onQuery}
              autoFocus
              {...comboboxInputA11y({
                activeDescendant: dropdownRowDomId(listId, navigation.activeId),
                controls: listId,
                open,
              })}
            />
          }
          footer={
            rows.status === "error" ? (
              <Action
                label={newBranchCopy.retry}
                tone="quiet"
                size="sm"
                onPress={onRetry}
              />
            ) : undefined
          }
        />
      )}
    </DropdownPortal>
  );
}

/**
 * The branch control: the branch glyph, the start branch in mono and the
 * chevron. Its name says what it picks, and it opens the Start from list.
 * While no read names the start branch, it waits as a placeholder of its own
 * box. After the read failed, it says Start from alone, and its list offers
 * Try again.
 */
function StartControl({
  start,
  failed,
  open,
  onOpen,
  anchor,
}: {
  start: string | undefined;
  failed: boolean;
  open: boolean;
  onOpen: () => void;
  anchor: RefObject<View | null>;
}) {
  if (start === undefined && !failed)
    return <ControlPlaceholder size="sm" width={160} />;
  return (
    <Action
      label={
        start === undefined
          ? newBranchCopy.startFrom
          : newBranchCopy.control(start)
      }
      tone="secondary"
      size="sm"
      singleLine
      block
      buttonRef={anchor}
      expanded={open}
      hasPopup="listbox"
      onPress={onOpen}
      testID="new-branch-start"
      content={
        <span className="fo-new-branch-control">
          <AgentIcon name="branch" size={14} />
          {start === undefined ? newBranchCopy.startFrom : <code>{start}</code>}
          <AgentIcon name="chevron" size={12} />
        </span>
      }
    />
  );
}

/**
 * The dialog's top row: the branch control with its Start from list, the new
 * branch with its proposed name, which waits as a bar while its read runs,
 * and the project at the row's end.
 */
export function NewBranchTop({
  project,
  start,
  name,
  rows,
  onPick,
  query,
  onQuery,
  onRetry,
}: {
  project: string;
  start: string | undefined;
  name: Resource<string>;
  rows: Resource<readonly StartRow[]>;
  onPick: (name: string) => void;
  query: string;
  onQuery: (next: string) => void;
  onRetry: () => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    onQuery("");
  }, [onQuery]);
  const pick = useCallback(
    (picked: string) => {
      onPick(picked);
      close();
    },
    [onPick, close],
  );
  return (
    <div className="fo-new-branch-top">
      <span className="fo-new-branch-start">
        <StartControl
          start={start}
          failed={rows.status === "error"}
          open={open}
          onOpen={() => setOpen((current) => !current)}
          anchor={anchor}
        />
        <StartFromList
          anchor={anchor}
          open={open}
          onClose={close}
          rows={rows}
          start={start}
          onPick={pick}
          query={query}
          onQuery={onQuery}
          onRetry={onRetry}
        />
      </span>
      <span className="fo-new-branch-name">
        <AgentIcon name="arrow" size={14} />
        <span>
          {newBranchCopy.to}{" "}
          {name.status === "ready" ? (
            <code>{name.value}</code>
          ) : name.status === "loading" ? (
            <TextBar width="9em" />
          ) : null}
        </span>
      </span>
      <span className="fo-new-branch-project">{project}</span>
    </div>
  );
}
