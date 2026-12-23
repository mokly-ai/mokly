/**
 * The catalogue's search: the toggle in the column's head, and the row below
 * the head that holds the field. The toggle opens the row and moves focus to
 * its field. The toggle, Close search, and Escape in the row close the row
 * and return focus to the toggle. The host holds the open state and the
 * query, and it clears the query of a row that closes. A row that the host
 * opens by itself, such as for a query that the reader did not type, leaves
 * focus where it is. A closed row stays mounted, so its field keeps its place
 * in the document.
 */

import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { IconSvg, SearchIcon } from "../icons/icons.js";
import { ariaKeyShortcuts } from "../key-cap/key-cap.js";
import { useKeyTooltip } from "../key-tooltip/key-tooltip.js";
import { useMergedRef } from "../merged-ref/merged-ref.js";

import type { NavigationSearch, SearchShortcut } from "./navigation-records.js";
import { SearchHint } from "./search-hint.js";

/**
 * The keys that open the search, which the toggle and the field name to
 * assistive technology. The host binds them.
 */
const SEARCH_KEYS = ["Ctrl+k", "Mod+k", "/"];

function searchKeys(search: NavigationSearch): string | undefined {
  if (search.shortcut === undefined) return;
  // Both modifiers act on each platform, so Mod names Meta here.
  return ariaKeyShortcuts(SEARCH_KEYS, "apple", search.singleKeys ?? true);
}

const LABEL = "Search catalogue";

/** The key that the toggle's tooltip names for each shortcut. */
const SHORTCUT_KEYS: Record<SearchShortcut, string> = {
  command: "⌘K",
  control: "Ctrl K",
};

/** The toggle's tooltip: its name, and its key where the search has one. */
function tooltip(shortcut: SearchShortcut | undefined): string {
  return shortcut === undefined
    ? LABEL
    : `${LABEL} (${SHORTCUT_KEYS[shortcut]})`;
}

/**
 * A control of the search as a button, as a link to its address, or, in a
 * static depiction without one, as a picture of itself.
 */
function SearchControl({
  button,
  children,
  className,
  href,
  label,
  operable,
  title,
}: {
  button: ReactNode;
  children: ReactNode;
  className: string;
  href: string | undefined;
  label: string;
  operable: boolean;
  title: string;
}) {
  if (href !== undefined)
    return (
      <a aria-label={label} className={className} href={href} title={title}>
        {children}
      </a>
    );
  if (operable) return button;
  return (
    <span aria-label={label} className={className} role="img" title={title}>
      {children}
    </span>
  );
}

/** The search's toggle, at the end of the column's head. */
export function SearchToggle({
  onToggle,
  operable,
  search,
  toggle,
}: {
  onToggle: () => void;
  operable: boolean;
  search: NavigationSearch;
  toggle: RefObject<HTMLButtonElement | null>;
}) {
  const { shortcut } = search;
  const hint = useKeyTooltip({
    control: "search",
    keyHints:
      shortcut === undefined
        ? undefined
        : {
            keys: { search: ["Mod+k"] },
            platform: shortcut === "command" ? "apple" : "other",
            singleKeys: search.singleKeys ?? true,
          },
    label: LABEL,
    side: "below",
  });
  const className = search.open
    ? "mbk-search-toggle open mbk-reset"
    : "mbk-search-toggle mbk-reset";
  return (
    <SearchControl
      button={
        <>
          <button
            {...hint.anchor}
            aria-controls={search.id}
            aria-expanded={search.open}
            aria-keyshortcuts={searchKeys(search)}
            aria-label={LABEL}
            className={className}
            onClick={onToggle}
            ref={toggle}
            title={hint.tooltip ? undefined : tooltip(shortcut)}
            type="button"
          >
            <SearchIcon />
          </button>
          {hint.tooltip}
        </>
      }
      className={className}
      href={search.toggleHref}
      label={LABEL}
      operable={operable}
      title={tooltip(shortcut)}
    >
      <SearchIcon />
    </SearchControl>
  );
}

/** The row of the search field, with the tag picker and Close search. */
export function SearchRow({
  input,
  onClose,
  operable,
  search,
}: {
  input: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  operable: boolean;
  search: NavigationSearch;
}) {
  const inputElement = useMergedRef(input, search.inputRef);
  const close = (
    <IconSvg size={14}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconSvg>
  );
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    if (event.defaultPrevented) return;
    if (search.onEscape?.(event.nativeEvent)) {
      event.preventDefault();
      return;
    }
    // An open picker, and a handler that already took the key, come first.
    if (search.tagPickerOpen) return;
    event.preventDefault();
    onClose();
  };
  return (
    <div
      className="mbk-search-row mbk-reset"
      data-mokly-search-row=""
      hidden={!search.open}
      onKeyDown={onKeyDown}
    >
      <div className="mbk-search mbk-reset">
        <SearchIcon />
        <input
          aria-keyshortcuts={operable ? searchKeys(search) : undefined}
          aria-label={LABEL}
          className="mbk-reset"
          data-mokly-search=""
          id={search.id}
          onChange={(event) => search.onSearch?.(event.currentTarget.value)}
          placeholder="Search"
          ref={inputElement}
          type="search"
          value={search.query}
        />
        {search.shortcut ? <SearchHint shortcut={search.shortcut} /> : null}
        {search.tagPicker}
        <SearchControl
          button={
            <button
              aria-label="Close search"
              className="mbk-search-close mbk-reset"
              onClick={onClose}
              title="Close search"
              type="button"
            >
              {close}
            </button>
          }
          className="mbk-search-close mbk-reset"
          href={search.closeHref}
          label="Close search"
          operable={operable}
          title="Close search"
        >
          {close}
        </SearchControl>
      </div>
    </div>
  );
}

/**
 * The toggle's and the row's choices, with their focus: the field takes focus
 * once a press on the toggle has opened its row, and the toggle takes it back
 * from a row that closes.
 */
export function useNavigationSearch(search: NavigationSearch | undefined) {
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const open = search?.open ?? false;
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    input.current?.focus();
  }, [open]);
  const onClose = () => {
    pressed.current = false;
    search?.onOpenChange?.(false);
    toggle.current?.focus();
  };
  const onToggle = () => {
    if (open) {
      onClose();
      return;
    }
    pressed.current = true;
    search?.onOpenChange?.(true);
  };
  return { input, onClose, onToggle, toggle };
}
