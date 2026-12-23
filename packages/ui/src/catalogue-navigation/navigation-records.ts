/**
 * The plain records of the catalogue column's search, filter and status line.
 * The host builds them from its change detection and its state.
 */

import type { ReactNode, Ref } from "react";

/**
 * The key that opens the search, which the search's tooltip names: `command`
 * names `⌘K`, the key of a Mac, and `control` names `Ctrl K`, the key of the
 * other platforms.
 */
export type SearchShortcut = "command" | "control";

/** The search of the catalogue: its toggle in the head and its field's row. */
export interface NavigationSearch {
  /** The address that Close search opens in a static depiction. */
  closeHref?: string | undefined;
  /** The id of the search field, unique in the document. */
  id: string;
  /** Receives the search field, for a host that moves focus to it. */
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Lets a host take Escape before the row closes. */
  onEscape?: ((event: KeyboardEvent) => boolean) | undefined;
  /**
   * Receives the open state that the toggle, Close search or Escape asks
   * for. The host clears the query of a search that closes, so that no
   * hidden query filters the tree.
   */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Receives each search text that the reader types. */
  onSearch?: ((query: string) => void) | undefined;
  /** Whether the field's row shows. */
  open: boolean;
  /** The search text. Without it, the field keeps its own text. */
  query?: string | undefined;
  /**
   * The shortcut that the tooltip names while the search keys open the
   * search, which then names its keys to assistive technology. Without it the
   * search names no key, such as where a host gives the keys to its own
   * command palette.
   */
  shortcut?: SearchShortcut | undefined;
  /** Whether the slash shortcut acts. The default is true. */
  singleKeys?: boolean | undefined;
  /** The control at the end of the field, such as a tag picker. */
  tagPicker?: ReactNode;
  /**
   * Whether that control shows its panel, which the host closes for Escape.
   * The row then leaves Escape to the host, so one Escape closes one layer.
   */
  tagPickerOpen?: boolean | undefined;
  /** The address that the toggle opens in a static depiction. */
  toggleHref?: string | undefined;
}

/** The state of change detection that the filter and the status show. */
export type NavigationChangesStatus =
  "pending" | "preparing" | "ready" | "unavailable";

/** The All and Changes filter above the tree. */
export interface NavigationFilter {
  status: NavigationChangesStatus;
  /** The filter that the tree applies. */
  view: "all" | "changes";
  /** The number of changed entries, shown once detection is ready. */
  count?: number | undefined;
}

/** The message that the tree shows under Changes in place of rows. */
export type NavigationStatusMessage =
  "none" | "pending" | "preparing" | "unavailable" | "unmatched";

/** The status line at the top of the tree. */
export interface NavigationStatus {
  message: NavigationStatusMessage;
  hidden: boolean;
}
