import { useCallback } from "react";

import type { Screen } from "../api/types";
import { appOrigin } from "../config";
import { listScreens } from "../data/publications";
import type { PagedItems } from "../data/publications";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useAddressSearch } from "../navigation/address";

import { readThreadKey } from "./comments/address";
import type { ViewerSelection } from "./host";
import type { SelectionDefaults } from "./selection";
import { shareLinkState } from "./share-state";
import type { ShareState } from "./share-state";

/** What the link of the reader's selection is composed from. */
export interface ShareLinkInput {
  projectId: string;
  publicationId?: string;
  /** The address the link names, from `shareTarget`. */
  target?: string;
  /** Whether the stage shows live screens, which have no screen list. */
  live: boolean;
  visibility: "private" | "public";
  selection: ViewerSelection;
  defaults: SelectionDefaults;
  comparable: boolean;
}

/** The screen list and the decision that shows the link. */
export interface ShareLinkRead {
  screens: Resource<PagedItems<Screen>>;
  reloadScreens: () => void;
  sharing: ShareState;
}

/**
 * The one link to what the reader is looking at, which Share shows and the
 * palette's Copy link copies: `shareLinkState` composes it from the target
 * address and the selection, after the publication's screen list when it has
 * a comparison. While the address names an open thread, the link names it
 * too. With `enabled` false nothing is read.
 */
export function useShareLink(
  input: ShareLinkInput,
  enabled = true,
): ShareLinkRead {
  const { projectId, publicationId, comparable } = input;
  const { thread } = readThreadKey(useAddressSearch());
  const screens = useResource(
    () =>
      publicationId === undefined
        ? Promise.reject(new Error("no publication"))
        : listScreens(projectId, publicationId),
    "viewer-screens:" + (publicationId ?? "none"),
    enabled && comparable && publicationId !== undefined,
  );
  return {
    screens: screens.state,
    reloadScreens: screens.reload,
    sharing: shareLinkState({
      walk: screens.state,
      selection: input.selection,
      defaults: input.defaults,
      comparable,
      target: input.target,
      live: input.live,
      origin: appOrigin,
      visibility: input.visibility,
      thread,
    }),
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
 * is composed as soon as the control can show, so that a press copies it at
 * once. Absent while `input` is absent, which is where the viewer offers no
 * Share. A press while the link waits copies nothing and answers false.
 */
export function useShareLinkCopy(
  input: ShareLinkInput | undefined,
): (() => Promise<boolean>) | undefined {
  const read = useShareLink(
    input ?? {
      projectId: "",
      live: false,
      visibility: "private",
      selection: noSelection,
      defaults: noDefaults,
      comparable: false,
    },
    input !== undefined,
  );
  const url = read.sharing.link?.url;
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
