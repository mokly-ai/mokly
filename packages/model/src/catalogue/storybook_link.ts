import type { CatalogueChanges } from "../generated/catalogue/CatalogueChanges.js";

/**
 * Whether a story page shows its link to the same story in the published
 * Storybook, under the
 * [Storybook links contract](../../../../docs/protocol/mokly-storybook-links.md#added-and-removed-entries).
 * It takes the entry's own Changes facts. Every page with a story URL shows
 * its link unless Changes is ready and reports the entry as added, because
 * the published Storybook does not hold that story yet. A changed story keeps
 * its link, and so does every story while Changes is not ready, as in a
 * catalogue without Changes.
 */
export function showsStorybookLink(changes: CatalogueChanges): boolean {
  return changes.status !== "ready" || changes.kind !== "added";
}
