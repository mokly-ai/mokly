import type { Screen } from "../api/types";
import type { PagedItems } from "../data/publications";
import type { Resource } from "../data/use-resource";
import { viewerPageHref } from "../navigation/viewer-path";

import { threadKey } from "./comments/address";
import type { ViewerSelection } from "./host";
import { shareableScreen } from "./screens";
import type { SelectionDefaults } from "./selection";
import { shareSelection } from "./share-selection";

/** The link Share copies and who can open it. */
export interface ShareLink {
  url: string;
  access: "public" | "members";
}

interface ShareInput {
  walk: Resource<PagedItems<Screen>>;
  selection: ViewerSelection;
  defaults: SelectionDefaults;
  /** Whether the stage shows a publication with a screen list. */
  comparable: boolean;
  /**
   * The address that the link names, from `shareTarget`, without the
   * viewer's keys; nothing while the address resolves.
   */
  target?: string;
  /** Whether the stage shows live screens, which have no screen list. */
  live: boolean;
  /** The public app origin, which the link starts with. */
  origin: string;
  visibility: "private" | "public";
  /** The open thread, whose key the link carries. */
  thread?: string;
}

/** The one display decision shared by the panel and its tests. */
export interface ShareState {
  screen?: string;
  /** The link, or nothing while it waits. */
  link?: ShareLink;
}

/**
 * The link of what the stage shows, which the app composes: the target
 * address with the screen and the view that `shareSelection` pins. A
 * publication with a screen list pins only a screen it lists, so the link
 * waits while a named screen waits for the list. A view sandbox has no screen
 * list, so its link pins the screen that the address names. While a thread
 * is open, the link names it too.
 */
export function shareLinkState(input: ShareInput): ShareState {
  const { walk, selection, defaults, comparable, target } = input;
  const listed = shareableScreen(walk, comparable, selection);
  const screen =
    input.live && selection.screen !== undefined
      ? { path: selection.screen, scheme: selection.scheme }
      : listed;
  const waiting =
    target === undefined ||
    (comparable && selection.screen !== undefined && walk.status === "loading");
  if (waiting) return { screen: screen?.path };
  const chosen = shareSelection(selection, defaults, screen);
  const url = new URL(target, input.origin);
  const put = (key: string, value: string | undefined) => {
    if (value !== undefined) url.searchParams.set(key, value);
  };
  put("catalogueScreen", chosen.screen);
  put("viewport", chosen.viewport);
  put("scheme", chosen.scheme);
  put(threadKey, input.thread);
  const access = input.visibility === "public" ? "public" : "members";
  const link = new URL(viewerPageHref(url.pathname + url.search), url);
  return { screen: screen?.path, link: { url: link.href, access } };
}
