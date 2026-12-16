import type {
  AgentChoice,
  AgentModels,
  ListedModel,
} from "../../data/agent-models";
import { efforts, listedModel, nearestEffort } from "../../viewer/agent/model";

/**
 * The rules of the Favourites section (`settings-dialog-agents.md`,
 * "Favourites"): the limit of five, the hidden favourites, and the effort
 * at which Add a favourite adds a model.
 */

/** The most favourites that the model menu shows, and the section keeps. */
export const favouriteLimit = 5;

/** A favourite's choice in the list: its model and its effort. */
function choiceKey(favourite: AgentChoice): string {
  return favourite.model + ":" + favourite.effort;
}

/**
 * A favourite as a row of the section: its choice, and a local ID that names
 * the row while its model and effort change, so a pick in the row's own
 * picker keeps the row, and its picker, in place.
 */
export interface FavouriteItem {
  id: string;
  choice: AgentChoice;
}

/** The number of the newest row ID. */
let lastRowId = 0;

/**
 * The rows of a list of favourites: each favourite takes the ID of the first
 * row of `previous` with its model and effort that no earlier favourite took,
 * or a new ID. So a saved list keeps the IDs of the rows that it answers.
 */
export function withRowIds(
  previous: readonly FavouriteItem[],
  choices: readonly AgentChoice[],
): FavouriteItem[] {
  const free = [...previous];
  return choices.map((choice) => {
    const at = free.findIndex(
      (item) => choiceKey(item.choice) === choiceKey(choice),
    );
    const id = at === -1 ? undefined : free.splice(at, 1)[0]?.id;
    return id === undefined ? newFavouriteItem(choice) : { id, choice };
  });
}

/** A new row of the section, such as a favourite that Add a favourite adds. */
export function newFavouriteItem(choice: AgentChoice): FavouriteItem {
  lastRowId += 1;
  return { id: "favourite-" + lastRowId, choice };
}

/**
 * The list that the section shows and sends after a change: the first row of
 * each model and effort, at most five, as the favourites route keeps them
 * (`agent-models.md`, "Routes"). So no two rows show one choice while
 * the save waits.
 */
export function keptFavourites(
  items: readonly FavouriteItem[],
): FavouriteItem[] {
  const seen = new Set<string>();
  return items
    .filter((item) => {
      const key = choiceKey(item.choice);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, favouriteLimit);
}

/** Whether a favourite's model left the list, so the menu leaves it out. */
export function isHidden(list: AgentModels, favourite: AgentChoice): boolean {
  return listedModel(list, favourite.model) === undefined;
}

/**
 * The favourite that a pick of `model` in Add a favourite adds: the model at
 * the nearest effort for the effort of the default choice, or, when that
 * choice is a favourite already, the nearest effort of the model that no
 * favourite holds, the lower efforts first, nearest first, then the higher.
 * Nothing when each effort of the model is a favourite.
 */
export function addedFavourite(
  list: AgentModels,
  favourites: readonly AgentChoice[],
  model: ListedModel,
): AgentChoice | undefined {
  const target = nearestEffort(model, list.defaultChoice.effort);
  const rank = efforts.indexOf(target);
  const held = (effort: AgentChoice["effort"]) =>
    favourites.some(
      (favourite) =>
        favourite.model === model.model && favourite.effort === effort,
    );
  const offered = efforts.filter((effort) => model.efforts.includes(effort));
  const below = offered.filter((effort) => efforts.indexOf(effort) < rank);
  const above = offered.filter((effort) => efforts.indexOf(effort) > rank);
  const order = [target, ...below.reverse(), ...above];
  const free = order.find((effort) => !held(effort));
  return free === undefined
    ? undefined
    : { agent: model.agent, model: model.model, effort: free };
}
