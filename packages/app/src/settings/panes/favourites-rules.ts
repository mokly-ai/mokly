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

/** A favourite's identity in the list: its model and its effort. */
export function favouriteKey(favourite: AgentChoice): string {
  return favourite.model + ":" + favourite.effort;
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
