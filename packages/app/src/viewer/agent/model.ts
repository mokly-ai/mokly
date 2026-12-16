import type { Every } from "../../api/data-checks";
import type {
  AgentChoice,
  AgentModels,
  ListedModel,
} from "../../data/agent-models";
import type {
  AgentEffort,
  AgentModelId,
  AgentSessionEvent,
  SessionAgent,
} from "../../data/agent-sessions";

/**
 * The choices of the composer's model menu, read from the deployment's model
 * list (`agent-models.md`): each tab's choice, the nearest effort of a
 * model, the default model of an agent, and the favourites that the menu
 * shows. The list gives the agent of each model, so a choice needs no agent
 * of its own.
 */

/** The model and the effort that the next message of a place runs at. */
export interface ModelChoice {
  model: AgentModelId;
  effort: AgentEffort;
}

const effortList = ["low", "medium", "high", "xhigh", "max"] as const;

/** Every effort, from the lowest up, checked against the generated type. */
export const efforts: Every<AgentEffort, typeof effortList> = effortList;

/** The entry of the list that holds a model, if the list holds it. */
export function listedModel(
  list: AgentModels,
  model: AgentModelId,
): ListedModel | undefined {
  return list.models.find((entry) => entry.model === model);
}

/** The agent that runs a model of the list. */
export function agentOf(
  list: AgentModels,
  model: AgentModelId,
): SessionAgent | undefined {
  return listedModel(list, model)?.agent;
}

/**
 * The nearest effort of a model for an effort: that effort when the model
 * offers it, else the nearest lower one that it offers, else its lowest.
 */
export function nearestEffort(
  model: ListedModel,
  effort: AgentEffort,
): AgentEffort {
  const rank = efforts.indexOf(effort);
  const lower = efforts
    .slice(0, rank + 1)
    .findLast((offered) => model.efforts.includes(offered));
  return (
    lower ??
    efforts.find((offered) => model.efforts.includes(offered)) ??
    effort
  );
}

/** A model of the list at the nearest effort that it offers for `effort`. */
export function choiceAt(model: ListedModel, effort: AgentEffort): ModelChoice {
  return { model: model.model, effort: nearestEffort(model, effort) };
}

/**
 * The default model of an agent: the model of the default choice when it
 * belongs to the agent, else the agent's first model of the list.
 */
export function defaultModelOf(
  list: AgentModels,
  agent: SessionAgent,
): ListedModel | undefined {
  const chosen = listedModel(list, list.defaultChoice.model);
  if (chosen?.agent === agent) return chosen;
  return list.models.find((entry) => entry.agent === agent);
}

/** The choice of a draft and of the New branch dialog: the default choice. */
export function defaultChoiceOf(list: AgentModels): ModelChoice {
  return {
    model: list.defaultChoice.model,
    effort: list.defaultChoice.effort,
  };
}

/** The model and the effort of a session's newest turn, if it has one. */
export function newestTurn(
  events: readonly AgentSessionEvent[],
): ModelChoice | undefined {
  const turn = events.findLast((event) => event.kind === "turn");
  return turn?.kind === "turn"
    ? { model: turn.model, effort: turn.effort }
    : undefined;
}

/**
 * The choice that a session's tab starts at: the model and the effort of
 * its newest turn, or before its first turn the default model of its agent
 * at the nearest effort for the effort of the default choice.
 */
export function sessionChoice(
  list: AgentModels,
  agent: SessionAgent,
  turn: ModelChoice | undefined,
): ModelChoice {
  if (turn !== undefined) return turn;
  const model = defaultModelOf(list, agent);
  return model === undefined
    ? defaultChoiceOf(list)
    : choiceAt(model, list.defaultChoice.effort);
}

/**
 * The favourites that the menu lists, in their order: each whose model the
 * list holds. A favourite whose model left the list is hidden.
 */
export function shownFavourites(
  list: AgentModels,
  favourites: readonly AgentChoice[],
): ModelChoice[] {
  return favourites
    .filter((favourite) => listedModel(list, favourite.model) !== undefined)
    .map((favourite) => ({ model: favourite.model, effort: favourite.effort }));
}

/**
 * The choice that a pick of a model gives: the model at the nearest effort
 * that it offers for `effort`, the current effort for a pick in All models
 * and its own effort for a favourite, which the list may no longer offer.
 */
export function pickedChoice(
  list: AgentModels,
  model: AgentModelId,
  effort: AgentEffort,
): ModelChoice {
  const listed = listedModel(list, model);
  return listed === undefined ? { model, effort } : choiceAt(listed, effort);
}

/** Whether two choices are the same model at the same effort. */
export function sameChoice(left: ModelChoice, right: ModelChoice): boolean {
  return left.model === right.model && left.effort === right.effort;
}
