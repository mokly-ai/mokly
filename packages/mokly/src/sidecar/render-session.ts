import { withAuthoringErrors } from "../authoring/errors.js";
import { validateDestination } from "../authoring/links.js";
import { definitionData } from "../authoring/runtime.js";
import type { RenderSession } from "../authoring/runtime.js";
import type { RenderContext } from "../authoring/types.js";

import type { Generation } from "./bundle.js";
import { SidecarError, detail, handleLocation } from "./errors.js";
import { markerToken } from "./marker-tokens.js";

export function renderScope(generation: Generation, handle: string) {
  const folder = generation.entryGraphs.get(
    handle.slice(0, handle.lastIndexOf("#")),
  );
  const graph =
    folder === undefined
      ? generation
      : (generation.graphs.get(folder) ?? generation);
  return {
    runtime: graph.runtime,
    exports: graph.exports,
    folder: folder ?? "",
  };
}

export type RenderScope = ReturnType<typeof renderScope>;

export async function withRenderSession<T>(
  generation: Generation,
  handle: string,
  {
    viewport,
    colorScheme,
    instanceEdits,
  }: {
    viewport: string;
    colorScheme: RenderContext["colorScheme"];
    instanceEdits?: RenderSession["instanceEdits"];
  },
  render: (session: RenderSession, scope: RenderScope) => T | Promise<T>,
): Promise<T> {
  const location = handleLocation(handle);
  const scope = renderScope(generation, handle);
  try {
    const session = renderSession(
      generation,
      { viewport: viewport as RenderContext["viewport"], colorScheme },
      location,
      scope,
    );
    session.instanceEdits = instanceEdits;
    return await scope.runtime.withSession(session, () =>
      render(session, scope),
    );
  } catch (error) {
    if (error instanceof SidecarError) throw error;
    throw new SidecarError(
      "render-failed",
      `${location} (${viewport}, ${colorScheme}): ${detail(error)}`,
    );
  }
}

export function renderSession(
  generation: Generation,
  context: RenderContext,
  location = "unknown module",
  { runtime, folder }: RenderScope = {
    runtime: generation.runtime,
    exports: generation.exports,
    folder: "",
  },
): RenderSession {
  let region = 0;
  const session: RenderSession = {
    context,
    sourceRoot: generation.params.sourceRoot,
    dependencyRoots: generation.dependencyRoots,
    sourcePaths: new Map(),
    location,
    inputIds: new Map(),
    nestedOwner: { kind: "entry", seen: new Set() },
    instances: [],
    slots: [],
    registrations: {
      get: (value) => generation.registrations.get(value, folder),
      split: (value, source) =>
        generation.registrations.split(folder, value, source),
    },
    markers: new Map(),
    placeholders: new Set(),
    nextRegion: () => `r-${++region}`,
    boundaries(start, end) {
      const first = markerToken();
      const last = markerToken();
      session.markers.set(first, { comment: start, pairedToken: last });
      session.markers.set(last, { comment: end, pairedToken: first });
      return [
        runtime.react.createElement("template", {
          "data-mokly-boundary": first,
        }),
        runtime.react.createElement("template", {
          "data-mokly-boundary": last,
        }),
      ];
    },
    link(target, fragment) {
      return withAuthoringErrors(() => {
        validateDestination(target, fragment);
        const registered = generation.registrations.get(target, folder);
        if (!registered)
          throw unknownLinkDefinition(generation, folder, target, location);
        if (!registered.path)
          throw new Error(
            `definition ${registered.handle} requires its resolved catalogue path`,
          );
        validateDestination(registered.path);
        return `mock:${registered.path}${fragment ? `#${fragment}` : ""}`;
      });
    },
    logicalLink(value) {
      const deferred = runtime.links.get(value);
      return deferred
        ? session.link(deferred.target, deferred.fragment, deferred.source)
        : value;
    },
  };
  return session;
}

export function unknownLinkDefinition(
  generation: Generation,
  folder: string,
  target: unknown,
  location: string,
): SidecarError {
  const data = definitionData(target);
  const split = generation.registrations.split(folder, target, data?.source);
  return new SidecarError(
    "unknown-link-definition",
    `${location}: referenced definition ${data?.input.title ?? "unknown"} from ${data?.source ?? "unknown module"} is not exported by an entry module${split}`,
  );
}
