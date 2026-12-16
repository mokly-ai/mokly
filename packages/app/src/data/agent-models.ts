import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
} from "../api/client";
import type { components } from "../api/generated/schema";

/**
 * The deployment's model list with its default choice, and the reader's
 * favourites (`agent-models.md`). The list is a setting of the deployment,
 * so the app never holds a model of its own. A deployment without a model
 * list answers each of these with `operation-unavailable`.
 */

type Schemas = components["schemas"];
/** The model list in its order, and the deployment's default choice. */
export type AgentModels = Schemas["AgentModels"];
/** One model of the list: its agent, its model ID, its label, its efforts. */
export type ListedModel = Schemas["AgentModel"];
/** A model ID with its agent and an effort: a favourite or the default. */
export type AgentChoice = Schemas["AgentChoice"];

/** Read the model list and the default choice. */
export function listAgentModels(): Promise<AgentModels> {
  return expectBody((id) =>
    api.GET("/v1/agent-models", { headers: correlationHeader(id) }),
  );
}

/**
 * Read the reader's favourites in the order of the model menu, the hidden
 * ones included, or the deployment's starting favourites when the reader
 * never saved any.
 */
export async function getAgentFavourites(): Promise<AgentChoice[]> {
  const answer = await expectBody((id) =>
    api.GET("/v1/account/agent-favourites", {
      headers: correlationHeader(id),
    }),
  );
  return answer.favourites;
}

/**
 * Replace the reader's whole list of favourites, and answer the saved list:
 * the API keeps the first of repeated choices, then the first five.
 */
export async function setAgentFavourites(
  favourites: readonly AgentChoice[],
): Promise<AgentChoice[]> {
  const answer = await expectBody((id) =>
    api.PUT("/v1/account/agent-favourites", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: { favourites: [...favourites] },
    }),
  );
  return answer.favourites;
}
