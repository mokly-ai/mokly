import { withAuthoringErrors } from "../authoring/errors.js";
import { earlierCompileLink } from "../authoring/link-tokens.js";
import { validateDestination } from "../authoring/links.js";
import { nestedSite } from "../authoring/nested-renders.js";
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

/** What the uses of a session took and recorded so far. */
export type RenderRecords = Pick<
  RenderSession,
  | "inputIds"
  | "nestedOwner"
  | "displaced"
  | "instances"
  | "slots"
  | "markers"
  | "regions"
>;

/** A copy that later uses of the session do not change. */
export function copyRecords(session: RenderRecords): RenderRecords {
  const {
    inputIds,
    nestedOwner,
    displaced,
    instances,
    slots,
    markers,
    regions,
  } = session;
  return structuredClone({
    inputIds,
    nestedOwner,
    displaced,
    instances,
    slots,
    markers,
    regions,
  });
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
  const session: RenderSession = {
    context,
    sourceRoot: generation.params.sourceRoot,
    dependencyRoots: generation.dependencyRoots,
    sourcePaths: new Map(),
    location,
    inputIds: new Map(),
    nestedOwner: { kind: "entry", site: nestedSite, seen: new Set() },
    displaced: new Map(),
    instances: [],
    slots: [],
    registrations: {
      get: (value) => generation.registrations.get(value, folder),
      split: (value, source) =>
        generation.registrations.split(folder, value, source),
    },
    markers: new Map(),
    placeholders: new Set(),
    regions: 0,
    nextRegion: () => `r-${++session.regions}`,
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
      if (deferred)
        return session.link(
          deferred.target,
          deferred.fragment,
          deferred.source,
        );
      return madeInCompile(generation, value)
        ? value
        : (earlierCompileLink(value) ?? value);
    },
  };
  return session;
}

/** Whether a runtime of this compile made a link token, also with a later fragment. */
function madeInCompile(generation: Generation, value: string): boolean {
  const token = value.split("#", 1)[0]!;
  return [generation, ...generation.graphs.values()].some(({ runtime }) =>
    runtime.links.has(token),
  );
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
