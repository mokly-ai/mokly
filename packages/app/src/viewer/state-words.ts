import type { Publication } from "../api/types";

import type { PublicationState } from "./resolution";
import { publicationState } from "./resolution";

/**
 * The words that the pill and History give each state, for a publication and
 * for a build alike, so that one state never reads two ways. A build names a
 * state as the pill names a publication's, as the build route requires.
 */
export const stateWords = {
  ready: "Ready",
  publishing: "Publishing now",
  failed: "Unable to publish",
  none: "Not published",
} as const satisfies Record<PublicationState, string>;

/** A state and its words, as the pill and a History row show them. */
export interface StateStatus {
  state: PublicationState;
  detail: string;
}

/**
 * What the pill and History say of one publication. A publication that is no
 * longer kept has the none state, but it was published once, so it reads No
 * longer kept rather than Not published.
 */
export function publicationStatus(publication: {
  state: Publication["state"];
}): StateStatus {
  const state = publicationState(publication);
  return {
    state,
    detail:
      publication.state === "expired" ? "No longer kept" : stateWords[state],
  };
}
