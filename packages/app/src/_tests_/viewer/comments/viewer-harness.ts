import { registerHooks } from "node:module";

import type { MoklyViewerHandle } from "@mokly/viewer";

/*
 * What the tests of the pins and of the pick share: the router's double, and a
 * viewer whose calls a test reads.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

/** A handle that records what the pick asks of the viewer. */
export function recorder(did: string[]): MoklyViewerHandle {
  const nothing = async () => undefined;
  return {
    select: () => undefined,
    highlightInstance: nothing,
    highlightInstances: nothing,
    highlightElements: nothing,
    scrollToInstance: nothing,
    scrollToElement: nothing,
    startPick: async (target) => {
      did.push("start " + String(target));
    },
    cancelPick: () => did.push("cancel"),
    setStageView: () => undefined,
    showPanel: () => did.push("show"),
    hidePanel: () => did.push("hide"),
    showFrame: () => did.push("show frame"),
    showMarker: (id) => did.push("show marker " + id),
  };
}
