/**
 * The search actions of the shell store: the open state of the catalogue's
 * search field, its query, and the tag picker that ends the field.
 */

import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import type { ViewerSelection } from "../host/types.js";

import { narrowShellShown } from "./layout_breakpoint.js";
import { clearTagTerm, parseSearchQuery, setTagTerm } from "./search_query.js";
import type { ShellStore } from "./store_context.js";
import type { ShellState } from "./store_state.js";

interface SearchActionsInput {
  setState: Dispatch<SetStateAction<ShellState>>;
  stateRef: MutableRefObject<ShellState>;
  /** Choose a selection, with the search text that it came from. */
  updateSelection(partial: Partial<ViewerSelection>, rawQuery?: string): void;
}

/**
 * The search actions. Each one that changes the query changes it first: an
 * uncontrolled embedded root commits its whole state with the selection, so
 * a state update before it would be lost.
 */
export function searchActions({
  setState,
  stateRef,
  updateSelection,
}: SearchActionsInput): Pick<
  ShellStore,
  "setSearch" | "setSearchOpen" | "setTagPicker" | "toggleTag"
> {
  const enter = (raw: string) => {
    const query = parseSearchQuery(raw);
    updateSelection({ search: query.freeText, tags: query.tags }, raw);
  };
  return {
    setSearch(value) {
      enter(value);
      setState((current) => ({ ...current, searchOpen: true }));
    },
    setSearchOpen(open) {
      if (open) {
        const sheet = narrowShellShown();
        setState((current) => ({
          ...current,
          ...(sheet && current.sheet !== "catalogue"
            ? { sheet: "catalogue" as const, sheetExpanded: false }
            : {}),
          searchOpen: true,
        }));
        return;
      }
      if (stateRef.current.query !== "") enter("");
      setState((current) => ({
        ...current,
        searchOpen: false,
        tagPickerOpen: false,
      }));
    },
    setTagPicker(open, index = stateRef.current.tagPickerIndex) {
      setState((current) => ({
        ...current,
        // The picker stands in the search field, which stays open when a
        // choice in the picker empties the query.
        ...(open ? { searchOpen: true } : {}),
        tagPickerIndex: index,
        tagPickerOpen: open,
      }));
    },
    toggleTag(tag) {
      const { query, selection } = stateRef.current;
      const selected = selection.tags.includes(tag.toLowerCase());
      enter(selected ? clearTagTerm(query, tag) : setTagTerm(query, tag));
      setState((state) => ({ ...state, tagPickerOpen: false }));
    },
  };
}
