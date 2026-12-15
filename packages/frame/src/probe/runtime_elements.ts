import type { elementInspection } from "./elements.js";
import type { ProbeMetadata } from "./metadata.js";

/**
 * The element requests of one runtime. Each request first takes the pending
 * mutations and authenticates the region markers of the usage, so it rejects
 * with the usage or marker error that instance inspection gives.
 */
export const runtimeElementRequests = (
  elements: ReturnType<typeof elementInspection> | undefined,
  metadata: ProbeMetadata,
  validate: () => void,
  pick: (active: boolean) => void,
) => {
  const request = () => {
    if (!elements) throw "unavailable";
    validate();
    return elements;
  };
  return {
    __listLayers: () => request().__layers(metadata),
    __listElements: (requested: readonly number[]) => request().list(requested),
    __elementBoxModel: (element: number) => request().boxModel(element),
    __scrollToElement: (element: number) => request().scroll(element),
    __pickElements(active: boolean) {
      if (!active) pick(false);
      request();
      pick(active);
    },
  };
};
