import { useCallback } from "react";

import type { Screen } from "../api/types";
import { getShareLink, listScreens } from "../data/publications";
import type { PagedItems } from "../data/publications";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";

import type { ViewerSelection } from "./host";
import type { SelectionDefaults } from "./selection";
import { shareLinkState } from "./share-state";
import type { ShareState } from "./share-state";

/** What the canonical link of the reader's selection is read for. */
export interface ShareLinkInput {
  projectId: string;
  publicationId?: string;
  selection: ViewerSelection;
  defaults: SelectionDefaults;
  comparable: boolean;
}

/** The screen list, the link read and the decision that shows the link. */
export interface ShareLinkRead {
  screens: Resource<PagedItems<Screen>>;
  reloadScreens: () => void;
  sharing: ShareState;
  reloadLink: () => void;
}

/**
 * The one read of the canonical link to what the reader is looking at, which
 * Share shows and the palette's Copy link copies: the publication's screen
 * list, when it has a comparison, then the link that the API mints for the
 * selection. `shareLinkState` decides when to request the link and when the
 * held link belongs to the selection. With `enabled` false nothing is read.
 */
export function useShareLink(
  input: ShareLinkInput,
  enabled = true,
): ShareLinkRead {
  const { projectId, publicationId, comparable } = input;
  const screens = useResource(
    () =>
      publicationId === undefined
        ? Promise.reject(new Error("no publication"))
        : listScreens(projectId, publicationId),
    "viewer-screens:" + (publicationId ?? "none"),
    enabled && comparable && publicationId !== undefined,
  );
  const share = {
    walk: screens.state,
    selection: input.selection,
    defaults: input.defaults,
    comparable,
    publicationId,
  };
  // The plan names the one link read. The second decision shows that read
  // only while it belongs to the current selection.
  const planned = shareLinkState(share);
  const link = useResource(
    () =>
      publicationId === undefined || planned.request === undefined
        ? Promise.reject(new Error("no link request"))
        : getShareLink(projectId, publicationId, planned.request.selection),
    planned.key,
    enabled && planned.request !== undefined,
    [],
    // The link for one key never changes, so enabling the same read again
    // keeps the held link. Try again still reads it again.
    { reloadOnEnable: false },
  );
  return {
    screens: screens.state,
    reloadScreens: screens.reload,
    sharing: shareLinkState(share, link),
    reloadLink: link.reload,
  };
}

/**
 * Write a link to the clipboard, and answer whether the browser took it. The
 * write starts at once, so a press that calls it copies inside its own
 * gesture, as Safari requires.
 */
export function copyLink(url: string): Promise<boolean> {
  const clipboard = globalThis.navigator?.clipboard;
  if (!clipboard) return Promise.resolve(false);
  return clipboard
    .writeText(url)
    .then(() => true)
    .catch(() => false);
}

/**
 * Copy link as Share's Copy link does, for a control outside Share: the link
 * is read as soon as the control can show, so that a press copies it at once.
 * Absent while `input` is absent, which is where the viewer offers no Share.
 * A press before the link is ready, or after its read failed, copies nothing
 * and answers false.
 */
export function useShareLinkCopy(
  input: ShareLinkInput | undefined,
): (() => Promise<boolean>) | undefined {
  const read = useShareLink(
    input ?? {
      projectId: "",
      selection: noSelection,
      defaults: noDefaults,
      comparable: false,
    },
    input !== undefined,
  );
  const visible = read.sharing.visible;
  const url = visible.status === "ready" ? visible.value.url : undefined;
  const copy = useCallback(
    () => (url === undefined ? Promise.resolve(false) : copyLink(url)),
    [url],
  );
  return input === undefined ? undefined : copy;
}

/** The selection of a closed read, which reads nothing. */
const noSelection: ViewerSelection = {
  view: "all",
  viewport: "both",
  scheme: "light",
  search: "",
  tags: [],
};

/** The defaults of a closed read. */
const noDefaults: SelectionDefaults = { scheme: "light" };
