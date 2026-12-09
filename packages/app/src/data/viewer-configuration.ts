import type { Configuration } from "../api/types";

import { readConfiguration } from "./auth";
import { useResource } from "./use-resource";
import type { Resource } from "./use-resource";

/** Call once in the viewer and give both agent controls the same state. */
export function useViewerConfiguration(): {
  state: Resource<Configuration>;
  reload: () => void;
} {
  const { state, reload } = useResource(readConfiguration, "configuration");
  return { state, reload };
}
