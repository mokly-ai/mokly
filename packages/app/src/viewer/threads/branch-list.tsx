import {
  DropdownList,
  DropdownPortal,
  comboboxInputA11y,
  dropdownListNavigationItems,
  dropdownRowDomId,
  selectedDropdownListEntryId,
  selectedOrFirstId,
  useComboboxNavigation,
} from "@firna/ui/dropdown";
import type { DropdownListEntry } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import type { InputFrameProps } from "@firna/ui/input";
import { Search } from "lucide-react-native";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import type { MouseEvent, RefObject } from "react";
import type { TextInput, View } from "react-native";

import { Pending } from "../../components/page-parts";
import { DropdownRowPlaceholder } from "../../components/placeholder-rows";
import type { Resource } from "../../data/use-resource";

import type { BranchRow, BranchSearch } from "./branches";
import { threadCopy } from "./copy";

/**
 * A list of the project's branches with its search, for the start branch of
 * the New thread box and for Change branch of a thread: the search field,
 * which searches through the start branches route and keeps the focus, then
 * the rows, the picked one checked.
 */

/** The width of an anchored list, in px: a branch name with its detail. */
const listWidth = 330;

/** The tallest a list grows before its rows scroll, in px. */
const listHeight = 320;

/** A key press in the search, as the package's field hands it over. */
type KeyPress = Parameters<NonNullable<InputFrameProps["onKeyPress"]>>[0];

/**
 * The rows of the list as the package's dropdown list takes them: the
 * branches, the picked one checked, or the line that no branch matches.
 * While a read runs, the list has no row. After a failed read, Try again is
 * the list's one row, unchecked, and so its active row, so the search's own
 * keys reach it: Enter reads again, as a press does.
 */
function listEntries(
  rows: Resource<readonly BranchRow[]>,
  picked: string | undefined,
  onPick: (name: string) => void,
  onRetry: () => void,
): DropdownListEntry[] {
  if (rows.status === "loading") return [];
  if (rows.status === "error")
    return [
      {
        id: "retry",
        label: threadCopy.retry,
        type: "item",
        onPress: onRetry,
      },
    ];
  if (rows.value.length === 0)
    return [{ id: "none", label: threadCopy.noBranches, type: "section" }];
  return rows.value.map((row) => ({
    id: row.name,
    label: row.name,
    secondary: row.detail,
    type: "item",
    disabled: row.disabled,
    selected: row.name === picked,
    onPress: () => onPick(row.name),
  }));
}

/**
 * The cause of a failed read in the list's header region, over Try again,
 * announced as an alert, because a screen reader on the search hears only
 * the active row. A list of options holds no Details.
 */
function ReadFailed() {
  return (
    <p className="fo-options-header" role="alert">
      {threadCopy.branchesFailed}
    </p>
  );
}

/**
 * A pointer press moves the focus at `mousedown`, so a list cancels that
 * default everywhere but in the search itself, and the press still runs its
 * row.
 */
function keepFocus(event: MouseEvent) {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
}

interface BranchListInput {
  /** The list's name, such as Start from. */
  label: string;
  open: boolean;
  /** Escape or, for an anchored list, a press outside it. */
  onClose: () => void;
  /** Tab or Shift+Tab out of the search. */
  onLeave: () => void;
  search: BranchSearch;
  picked: string | undefined;
  onPick: (name: string) => void;
}

/**
 * The search over the rows. While a read runs, one placeholder row stands
 * under the search, and after a failed read, the cause leads the list over
 * Try again.
 */
export function BranchList({
  label,
  open,
  onClose,
  onLeave,
  search,
  picked,
  onPick,
  maxHeight = listHeight,
}: BranchListInput & { maxHeight?: number }) {
  const { rows, query, setQuery, reload } = search;
  const listId = useId();
  const field = useRef<TextInput>(null);
  // Assistive technology can move the focus onto Try again, whose row goes
  // while the retry reads, so the search takes the focus back first.
  const retry = useCallback(() => {
    field.current?.focus();
    reload();
  }, [reload]);
  const entries = useMemo(
    () => listEntries(rows, picked, onPick, retry),
    [rows, picked, onPick, retry],
  );
  const onKeyPress = (event: KeyPress) => {
    if (event.nativeEvent.key === "Tab") onLeave();
  };
  const navigation = useComboboxNavigation({
    entries,
    onClose,
    onOpen: () => undefined,
    open,
  });
  // The list can stay mounted while it is closed, and a hover moves its
  // active row, so each opening starts again on the picked branch.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open)
      navigation.setActiveId(
        selectedOrFirstId(
          dropdownListNavigationItems(entries),
          selectedDropdownListEntryId(entries),
        ),
      );
  }
  return (
    <div style={{ display: "contents" }} onMouseDown={keepFocus}>
      <DropdownList
        label={label}
        listId={listId}
        activeId={navigation.activeId}
        onActiveIdChange={navigation.setActiveId}
        highlightVariant="ringFill"
        maxHeight={maxHeight}
        onClose={onClose}
        entries={entries}
        header={rows.status === "error" ? <ReadFailed /> : undefined}
        search={
          <InputFrame
            inputRef={field}
            accessibilityLabel={threadCopy.searchBranches}
            placeholder={threadCopy.searchBranches}
            prefixIcon={Search}
            size="sm"
            value={query}
            onChangeText={setQuery}
            onKeyPress={onKeyPress}
            autoFocus
            {...comboboxInputA11y({
              activeDescendant: dropdownRowDomId(listId, navigation.activeId),
              controls: listId,
              open,
            })}
          />
        }
      />
      {rows.status === "loading" && (
        <Pending label="Reading the branches" labelMode="screen-reader-only">
          <DropdownRowPlaceholder />
        </Pending>
      )}
    </div>
  );
}

/**
 * The list open beneath a control, in the package's dropdown surface. It
 * takes keys from the whole document while it is open, so Tab or Shift+Tab
 * out of the search closes it, and the page moves the focus.
 */
export function AnchoredBranchList({
  anchor,
  testID,
  ...list
}: BranchListInput & {
  anchor: RefObject<View | null>;
  testID: string;
}) {
  return (
    // The portal's own padding is above its content, so the handler stands
    // around the portal too, whose events reach it through the React tree.
    <div style={{ display: "contents" }} onMouseDown={keepFocus}>
      <DropdownPortal
        testID={testID}
        anchorRef={anchor}
        minWidth={listWidth}
        maxWidth={listWidth}
        maxHeight={listHeight}
        onClose={list.onClose}
        open={list.open}
      >
        {(placement) => (
          <BranchList {...list} maxHeight={placement.maxHeight} />
        )}
      </DropdownPortal>
    </div>
  );
}
