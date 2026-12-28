import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";
import type { ViteRendererState } from "../generated/sidecar/ViteRendererState.js";

import type { ReadStates } from "./failed-lookups.js";
import { pathState } from "./file-states.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";

type Evidence = ReuseEvidence["inputs"];

/**
 * Each place where a file can give a missing import of a failed renderer a target. Vite looks for
 * a missing import only once, so the `earlier` places stay while a renderer fails.
 */
export function missingPlaces(
  paths: ModulePaths,
  renderers: Readonly<Record<string, ViteRendererState>>,
  earlier: ReadStates = new Map(),
): ReadStates {
  const failed = Object.values(renderers).some(
    ({ status }) => status === "failed",
  );
  if (!failed) return new Map();
  const places = [...missingImports(paths).files].filter(([file]) => {
    try {
      return paths.name(file);
    } catch {
      // A file outside the roots of the request has no name, so nothing can watch it.
      return false;
    }
  });
  return new Map([...earlier, ...places]);
}

/** The places of all graphs. A graph that found no file wins, because a later file repairs it. */
export function mergedPlaces(graphs: Iterable<ReadStates>): ReadStates {
  const places = new Map<string, string | null>();
  for (const graph of graphs)
    for (const [file, state] of graph)
      if (state === null || !places.has(file)) places.set(file, state);
  return places;
}

/**
 * `inputs` with the state of each place, or nothing when an input of the same path does not prove
 * that state. The content of a place is no evidence, because a place can reach a file that the
 * request must not read.
 */
export function withPlaces(
  inputs: Evidence,
  places: ReadStates,
): Evidence | undefined {
  const joined = { ...inputs };
  for (const [file, state] of places) {
    const known = inputs[file];
    if (known === undefined)
      joined[file] =
        state === null ? { kind: "noFile" } : { kind: "state", state };
    else if (!proves(known.kind, file, state)) return undefined;
  }
  return joined;
}

function proves(
  kind: Evidence[string]["kind"],
  file: string,
  state: string | null,
): boolean {
  if (state !== null) return kind === "file";
  return (
    kind === "absent" ||
    kind === "noFile" ||
    (kind === "link" && pathState(file) === null)
  );
}
