import { favourites } from "./agent-models";
import type { ModelChoice } from "./agent-models";

/**
 * The Favourites section of the personal Agents pane: its words, and the
 * favourites that each of its drawings lists. Cal's favourites come from
 * `agent-models.ts`.
 */

/** The words of the section. */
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
    model + " is already a favourite at every effort.",
  /** The cause of a change that the account did not save. */
  notSaved: "The change wasn’t saved. Try again.",
  /** The name of a row's ×, from the favourite's words. */
  remove: (name: string) => "Remove " + name,
} as const;

/**
 * What a drawing of the section shows: Cal's saved favourites, no
 * favourite, the list of Add a favourite open, five favourites, a pick of
 * Add a favourite that added nothing, a failed save, or the open picker of
 * one row.
 */
export type FavouritesState =
  "saved" | "empty" | "add" | "full" | "no-free-effort" | "failed" | "picker";

/** The fifth favourite, which fills the list. */
const fifth: ModelChoice = { model: "gpt-6.2-astra", effort: "medium" };

/**
 * The favourites that a drawing lists. After a pick of Haiku 5.5 that added
 * nothing, the list holds Haiku 5.5 at each of its four efforts.
 */
export const sectionFavourites: Record<
  FavouritesState,
  readonly ModelChoice[]
> = {
  saved: favourites,
  empty: [],
  add: favourites,
  full: [...favourites, fifth],
  "no-free-effort": [
    { model: "claude-haiku-5-5", effort: "low" },
    { model: "claude-haiku-5-5", effort: "medium" },
    { model: "claude-haiku-5-5", effort: "high" },
    { model: "claude-haiku-5-5", effort: "max" },
  ],
  failed: favourites,
  picker: favourites,
};

/** The model whose pick added nothing in the no-free-effort drawing. */
export const takenModel = "Haiku 5.5";

/**
 * The row whose picker the picker drawing shows open: GPT-6.2 Sol High, the
 * last, whose menu opens below it over no other row.
 */
export const pickedRow = 3;
