import {
  DropdownList,
  DropdownPortal,
  comboboxInputA11y,
  dropdownRowDomId,
  useComboboxNavigation,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import type { InputFrameProps } from "@firna/ui/input";
import { Search } from "lucide-react-native";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";
import type { TextInput, View } from "react-native";

import { Pending } from "../../components/page-parts";
import { DropdownRowPlaceholder } from "../../components/placeholder-rows";
import type { Resource } from "../../data/use-resource";

import { newBranchCopy } from "./new-branch-copy";
import type { StartRow } from "./start-from";

/**
 * The New branch dialog's Start from list, which the branch control opens,
 * and the wait of each read of the start branches, which the dialog's top
 * row draws too, as the catalogue's `agent-new-branch-top.tsx` draws them.
 */

/** The width of the Start from list, in px: a branch name with its detail. */
const listWidth = 330;

/** The tallest the Start from list grows before its rows scroll, in px. */
const listHeight = 320;

/** A key press in the search, as the package's field hands it over. */
type KeyPress = Parameters<NonNullable<InputFrameProps["onKeyPress"]>>[0];

/**
 * The wait of a read of the start branches: the layout that it waits for,
 * with the read named for screen readers only, because neither the top row
 * nor the list has a text place for the name. The parity checks of the
 * catalogue read the name here.
 */
export function BranchesWait({ children }: { children: ReactNode }) {
  return (
    <Pending label="Reading the branches" labelMode="screen-reader-only">
      {children}
    </Pending>
  );
}

/**
 * The rows of the list as the package's dropdown list takes them: the
 * branches, the picked one checked, or the line that no branch matches.
 * While a read runs, the list has no row. After a failed read, Try again is
 * the list's one row, unchecked, and so its active row, so the search's own
 * keys reach it: Enter reads again, as a press does.
 */
function listEntries(
  rows: Resource<readonly StartRow[]>,
  start: string | undefined,
  onPick: (name: string) => void,
  onRetry: () => void,
): DropdownListEntry[] {
  if (rows.status === "loading") return [];
  if (rows.status === "error")
    return [
      {
        id: "retry",
        label: newBranchCopy.retry,
        type: "item",
        onPress: onRetry,
      },
    ];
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

/** The row that Enter picks when the list opens: the picked one, or the first. */
function firstActive(entries: readonly DropdownListEntry[]): string | null {
  const rows = entries.flatMap((entry) =>
    entry.type === "item" ? [entry] : [],
  );
  return (rows.find((row) => row.selected) ?? rows[0])?.id ?? null;
}

/**
 * The cause of a failed read in the list's header region, over Try again,
 * announced as an alert, because a screen reader on the search hears only
 * the active row. A list of options holds no Details.
 */
function ReadFailed() {
  return (
    <p className="fo-options-header" role="alert">
      {newBranchCopy.readFailed}
    </p>
  );
}

/**
 * The Start from list, open beneath the branch control in the package's
 * dropdown surface: its search field, which searches through the start
 * branches route and keeps the focus, then the rows, the picked one checked.
 * While a read runs, one placeholder row stands under the search, and after
 * a failed read, the cause leads the list over Try again. The list takes
 * keys from the whole document while it is open, so Tab or Shift+Tab out of
 * the search closes it, and the dialog's own trap moves the focus. A pointer
 * press moves the focus at `mousedown`, so the list cancels that default
 * everywhere but in the search itself, and the press still runs its row.
 */
export function StartFromList({
  anchor,
  open,
  onClose,
  onLeave,
  rows,
  start,
  onPick,
  query,
  onQuery,
  onRetry,
}: {
  anchor: RefObject<View | null>;
  open: boolean;
  /** Escape or a press outside the list. */
  onClose: () => void;
  /** Tab or Shift+Tab out of the search. */
  onLeave: () => void;
  rows: Resource<readonly StartRow[]>;
  start: string | undefined;
  onPick: (name: string) => void;
  query: string;
  onQuery: (next: string) => void;
  onRetry: () => void;
}) {
  const listId = useId();
  const search = useRef<TextInput>(null);
  // Assistive technology can move the focus onto Try again, whose row goes
  // while the retry reads, so the search takes the focus back first.
  const retry = useCallback(() => {
    search.current?.focus();
    onRetry();
  }, [onRetry]);
  const entries = useMemo(
    () => listEntries(rows, start, onPick, retry),
    [rows, start, onPick, retry],
  );
  const keepFocus = (event: MouseEvent) => {
    if (!Object.is(event.target, search.current)) event.preventDefault();
  };
  const onKeyPress = (event: KeyPress) => {
    if (event.nativeEvent.key === "Tab") onLeave();
  };
  const navigation = useComboboxNavigation({
    entries,
    onClose,
    onOpen: () => undefined,
    open,
  });
  // The list stays mounted while it is closed, and a hover moves its active
  // row, so each opening starts again on the picked branch.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) navigation.setActiveId(firstActive(entries));
  }
  return (
    // The portal's own padding is above its content, so the handler stands
    // around the portal, whose events reach it through the React tree.
    <div style={{ display: "contents" }} onMouseDown={keepFocus}>
      <DropdownPortal
        testID="start-from-list"
        anchorRef={anchor}
        minWidth={listWidth}
        maxWidth={listWidth}
        maxHeight={listHeight}
        onClose={onClose}
        open={open}
      >
        {(placement) => (
          <>
            <DropdownList
              label={newBranchCopy.startFrom}
              listId={listId}
              activeId={navigation.activeId}
              onActiveIdChange={navigation.setActiveId}
              highlightVariant="ringFill"
              maxHeight={placement.maxHeight}
              onClose={onClose}
              entries={entries}
              header={rows.status === "error" ? <ReadFailed /> : undefined}
              search={
                <InputFrame
                  inputRef={search}
                  accessibilityLabel={newBranchCopy.search}
                  placeholder={newBranchCopy.search}
                  prefixIcon={Search}
                  size="sm"
                  value={query}
                  onChangeText={onQuery}
                  onKeyPress={onKeyPress}
                  autoFocus
                  {...comboboxInputA11y({
                    activeDescendant: dropdownRowDomId(
                      listId,
                      navigation.activeId,
                    ),
                    controls: listId,
                    open,
                  })}
                />
              }
            />
            {rows.status === "loading" && (
              <BranchesWait>
                <DropdownRowPlaceholder />
              </BranchesWait>
            )}
          </>
        )}
      </DropdownPortal>
    </div>
  );
}
