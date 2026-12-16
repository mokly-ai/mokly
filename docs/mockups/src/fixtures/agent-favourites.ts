import {
  effortLabels,
  favourites,
  modelLabel,
  modelMenuCopy,
} from "./agent-models";
import type { Effort, ModelChoice } from "./agent-models";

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
  /** The working word of a row's × while its removal saves. */
  removing: "Removing…",
  /** What a screen reader hears while a removal saves. */
  removingHeard: (name: string) => "Removing " + name,
  /**
   * The line under a hidden favourite, around its model ID, which the
   * section draws as code.
   */
  hidden: {
    before: "Hidden from the model menu, because ",
    after: " is no longer available.",
  },
} as const;

/**
 * A favourite whose model the deployment's model list no longer holds. It
 * stays saved, and the model menu leaves it out. The list gives no label for
 * the model, so the section names its model ID.
 */
export interface HiddenFavourite {
  model: string;
  effort: Effort;
  hidden: true;
}

/** A saved favourite: a choice of the model list, or a hidden one. */
export type SavedFavourite = ModelChoice | HiddenFavourite;

/** Whether a saved favourite is hidden from the model menu. */
export function isHidden(
  favourite: SavedFavourite,
): favourite is HiddenFavourite {
  return "hidden" in favourite;
}

/** The model of a favourite in words: its label, or a hidden one's ID. */
export function favouriteModel(favourite: SavedFavourite): string {
  return isHidden(favourite) ? favourite.model : modelLabel(favourite);
}

/** A favourite in words: its model, then its effort. */
export function favouriteName(favourite: SavedFavourite): string {
  return favouriteModel(favourite) + " " + effortLabels[favourite.effort];
}

/** The name of a row's picker, as the menu's face names a choice. */
export function favouriteFace(favourite: SavedFavourite): string {
  return (
    modelMenuCopy.name +
    ": " +
    favouriteModel(favourite) +
    ", " +
    effortLabels[favourite.effort]
  );
}

/** Cal's old favourite of a retired model, Opus 5.1 at Max. */
export const retiredFavourite: HiddenFavourite = {
  model: "claude-opus-5-1",
  effort: "max",
  hidden: true,
};

/**
 * What a drawing of the section shows: Cal's saved favourites, no
 * favourite, the list of Add a favourite open, five favourites, a pick of
 * Add a favourite that added nothing, a failed save, the open picker of
 * one row, a favourite that the model menu hides, or a removal that saves.
 */
export type FavouritesState =
  | "saved"
  | "empty"
  | "add"
  | "full"
  | "no-free-effort"
  | "failed"
  | "failed-empty"
  | "picker"
  | "hidden"
  | "saving";

/** The fifth favourite, which fills the list. */
const fifth: ModelChoice = { model: "gpt-6.2-astra", effort: "medium" };

/**
 * The favourites that a drawing lists. After a pick of Haiku 5.5 that added
 * nothing, the list holds Haiku 5.5 at each of its four efforts. In the
 * hidden drawing, Cal's old Opus 5.1 Max stands in place of Opus 5.5 Max.
 */
export const sectionFavourites: Record<
  FavouritesState,
  readonly SavedFavourite[]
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
  "failed-empty": [],
  picker: favourites,
  hidden: favourites.map((favourite, index) =>
    index === 1 ? retiredFavourite : favourite,
  ),
  saving: favourites,
};

/** The model whose pick added nothing in the no-free-effort drawing. */
export const takenModel = "Haiku 5.5";

/**
 * The row whose picker the picker drawing shows open: GPT-6.2 Sol High, the
 * last, whose menu opens below it over no other row.
 */
export const pickedRow = 3;

/** The row whose removal the saving drawing holds: Opus 5.5 Max. */
export const removedRow = 1;
