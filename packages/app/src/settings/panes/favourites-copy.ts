/**
 * The words of the Favourites section of the personal Agents pane, as
 * `settings-dialog-agents.md` gives them. The catalogue's drawings draw the
 * same words from `docs/mockups/src/fixtures/agent-favourites.ts`, and the
 * label comparison reads them here, so each one is a whole literal.
 */
export const favouritesCopy = {
  section: "Favourites",
  intro: "The model menu lists these first, in this order.",
  add: "Add a favourite",
  /** The line in place of the list while the account has no favourite. */
  empty: "Add a favourite to show it first in the model menu.",
  /** The line under the list while it holds the most favourites. */
  limit:
    "The model menu shows five favourites at most. Remove one to add another.",
  /** Why a pick of Add a favourite added nothing. */
  noFreeEffort: (model: string) =>
    `${model} is already a favourite at every effort.`,
  /** The cause of a change that the account did not save. */
  notSaved: "The change wasn’t saved. Try again.",
  /** The name of a row's ×, from the favourite's words. */
  remove: (name: string) => `Remove ${name}`,
  /** The working words of the control that a save started. */
  adding: "Adding…",
  removing: "Removing…",
  saving: "Saving…",
  /** What a screen reader hears while a save runs, from the favourite's words. */
  addingHeard: (name: string) => `Adding ${name}`,
  removingHeard: (name: string) => `Removing ${name}`,
  savingHeard: (name: string) => `Saving ${name}`,
  movingHeard: (name: string) => `Moving ${name}`,
  /** The line under a hidden favourite, around its model ID as code. */
  hidden: {
    before: "Hidden from the model menu, because ",
    after: " is no longer available.",
  },
} as const;
