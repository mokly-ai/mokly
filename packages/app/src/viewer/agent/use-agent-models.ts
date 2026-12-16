import { useMemo } from "react";

import { getAgentFavourites, listAgentModels } from "../../data/agent-models";
import type { AgentChoice, AgentModels } from "../../data/agent-models";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";

/**
 * What the model menus of the viewer read: the deployment's model list with
 * its default choice, and the reader's favourites. The Agent tab and the New
 * branch dialog share one read of each.
 */
export interface ModelSource {
  list: Resource<AgentModels>;
  /**
   * The reader's favourites in the order of the menu, hidden ones included.
   * While their read waits, and after it failed, the menu lists none and
   * starts with All models, so the menu still picks every model.
   */
  favourites: readonly AgentChoice[];
}

/** The scope that a save of the favourites invalidates, so menus read again. */
export const favouritesScope = "agent-favourites";

/** Read the model list and the reader's favourites while `enabled`. */
export function useAgentModels(
  readerId: string,
  enabled: boolean,
): ModelSource {
  const list = useResource(listAgentModels, "agent-models", enabled);
  const favourites = useResource(
    getAgentFavourites,
    "agent-favourites:" + readerId,
    enabled,
    [favouritesScope],
  );
  const held = favourites.state;
  return useMemo(
    () => ({
      list: list.state,
      favourites: held.status === "ready" ? held.value : [],
    }),
    [list.state, held],
  );
}
