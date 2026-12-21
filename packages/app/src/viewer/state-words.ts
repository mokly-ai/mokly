import type { Publication } from "../api/types";

import type { PublicationState } from "./resolution";
import { publicationState } from "./resolution";

/**
 * The words that History gives each state, for a publication and for a build
 * alike, so that one state never reads two ways.
 */
export const stateWords = {
  ready: "Ready",
  publishing: "Publishing now",
  failed: "Unable to publish",
  none: "Not published",
} as const satisfies Record<PublicationState, string>;

/** A state and its words, as a History row shows them. */
export interface StateStatus {
  state: PublicationState;
  detail: string;
}

/**
 * What History says of one publication. A publication that is no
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
