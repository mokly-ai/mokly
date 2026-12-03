import { validateDestination } from "../authoring/links.js";
import { definitionData } from "../authoring/runtime.js";
import type { RenderSession } from "../authoring/runtime.js";
import type { RenderContext } from "../authoring/types.js";

import { boundaryTokens } from "./boundary-tokens.js";
import type { Generation } from "./bundle.js";
import { SidecarError } from "./errors.js";

/** One token pool for the sidecar process, shared by its render sessions. */
const nextToken = boundaryTokens();

export function renderSession(
  generation: Generation,
  context: RenderContext,
  location = "unknown module",
): RenderSession {
  let region = 0;
  const session: RenderSession = {
    context,
    sourceRoot: generation.params.sourceRoot,
    dependencyRoots: generation.dependencyRoots,
    sourcePaths: new Map(),
    location,
    inputOrders: new Map(),
    instances: [],
    slots: [],
    registrations: generation.registrations,
    markers: new Map(),
    placeholders: new Set(),
    nextRegion: () => `r-${++region}`,
    boundary(comment) {
      const token = nextToken();
      session.markers.set(token, comment);
      return generation.runtime.react.createElement("template", {
        "data-mokly-boundary": token,
      });
    },
    link(target, fragment) {
      validateDestination(target, fragment);
      const registered =
        typeof target === "object" && target !== null
          ? generation.registrations.get(target)
          : undefined;
      if (!registered)
        throw new SidecarError(
          "unknown-link-definition",
          `${location}: referenced definition ${definitionData(target)?.input.title ?? "unknown"} from ${definitionData(target)?.source ?? "unknown module"} is not exported by an entry module`,
        );
      if (!registered.path)
        throw new Error(
          `definition ${registered.handle} requires its resolved catalogue path`,
        );
      validateDestination(registered.path);
      return `mock:${registered.path}${fragment ? `#${fragment}` : ""}`;
    },
    logicalLink(value) {
      const deferred = generation.runtime.links.get(value);
      return deferred
        ? session.link(deferred.target, deferred.fragment, deferred.source)
        : value;
    },
  };
  return session;
}
