/**
 * The catalogue's search as the column's record. This hook reads the store,
 * the identifier scope and the host of the search keys, and
 * `@mokly/ui/catalogue-navigation` renders the search's toggle and field with
 * their focus. The hook moves focus to the field for a search key, which can
 * also open the catalogue's sheet in the compact layout.
 */

import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

import type { NavigationSearch } from "@mokly/ui/catalogue-navigation";

import { useShellIdentifier } from "./identifier_context.js";
import { useShellRoot } from "./root_context.js";
import { useSearchKeyHost } from "./search_key_host.js";
import { useSearchShortcut } from "./search_shortcut.js";
import { escapeShell, useShellKeyAction } from "./shell_key_bindings.js";
import { useSingleKeys } from "./shell_key_sheet.js";
import { useLatestShellStore, type ShellStore } from "./store_context.js";
import { searchShown } from "./store_state.js";
import { SearchTagPicker } from "./tags.js";

/** The search record of a store, with the search keys bound to it. */
export function useCatalogueSearch(store: ShellStore): NavigationSearch {
  const latest = useLatestShellStore(store);
  const elements = useShellRoot()?.elements;
  const id = useShellIdentifier("mb-search");
  const input = useRef<HTMLInputElement>(null);
  const requested = useRef(false);
  const takeFocus = useCallback(() => {
    const field = input.current;
    if (!requested.current || !field) return;
    field.focus();
    // A field that does not show yet takes no focus, so the request waits for
    // the render that shows it.
    if (field.matches(":focus")) requested.current = false;
  }, []);
  const focusSearch = useCallback(() => {
    requested.current = true;
    if (searchShown(latest.current.state)) takeFocus();
    if (requested.current) latest.current.setSearchOpen(true);
  }, [latest, takeFocus]);
  const host = useSearchKeyHost();
  useShellKeyAction("search", () => {
    (host ?? focusSearch)();
    return true;
  });
  const { query, searchOpen, sheet, tagPickerOpen } = store.state;
  const open = searchShown({ query, searchOpen });
  useLayoutEffect(takeFocus, [open, sheet, takeFocus]);
  const platformShortcut = useSearchShortcut();
  const shortcut = host === undefined ? platformShortcut : undefined;
  const singleKeys = useSingleKeys();
  const { tags } = store.catalogue;
  const tagPicker = useMemo(() => <SearchTagPicker tags={tags} />, [tags]);
  return useMemo(
    () => ({
      id,
      inputRef: input,
      onEscape: (event) => escapeShell(elements, event.target, latest.current),
      onOpenChange: (next) => latest.current.setSearchOpen(next),
      onSearch: (next) => latest.current.setSearch(next),
      open,
      query,
      shortcut,
      singleKeys,
      tagPicker,
      tagPickerOpen,
    }),
    [
      elements,
      id,
      latest,
      open,
      query,
      shortcut,
      singleKeys,
      tagPicker,
      tagPickerOpen,
    ],
  );
}
