/**
 * Why a marker is `unavailable`, under the
 * [marker states](../../../../docs/protocol/mokly-viewer-markers.md#causes).
 * A frame of the marker's view tells it first. Without one, the catalogue
 * and the open entry do.
 */

import type { ShellCatalogueComponent } from "../catalogue/scoped_types.js";
import type { InstanceRef, MarkerCause } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { DetailDelivery } from "./data_requests.js";
import {
  frameIsShown,
  frameUsageState,
  matchesFrameScope,
} from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import type { MarkerTarget } from "./host_targets.js";
import type { ShellView } from "./views.js";

type Scope = Omit<InstanceRef, "key">;

/** Why no frame of the stage has a view. */
export type MissingViewCause = (scope: Scope) => MarkerCause;

/**
 * The cause of a view that no frame has: the catalogue does not hold it, its
 * entry is open and waits for its details or its frame, or another view
 * shows.
 */
export function missingViewCause(
  catalogue: Catalogue,
  view: ShellView,
  delivery: DetailDelivery | undefined,
): MissingViewCause {
  return (scope) => {
    if (!holdsView(catalogue, scope)) return "absent";
    if (!opens(catalogue, view, scope)) return "other-view";
    if (delivery?.status === "failed") return "unknown";
    const loaded = !delivery || delivery.status === "ready";
    // A use case mounts the steps of its shown view only. Any other entry
    // mounts every view, so a view without a frame is about to have one.
    return loaded && scope.stepIndex !== undefined ? "other-view" : "pending";
  };
}

/** Whether the current catalogue has a view, and a use case with its step. */
function holdsView(catalogue: Catalogue, scope: Scope): boolean {
  const { screenPath, stepIndex, viewport, colorScheme } = scope;
  const entry = catalogue.entries.find(({ path }) => path === screenPath);
  return (
    (entry?.kind === "screen" || entry?.kind === "component") &&
    entry.views.some(
      (view) => view.viewport === viewport && view.colorScheme === colorScheme,
    ) &&
    (stepIndex === undefined ||
      catalogue.publicModel.useCases.some(
        ({ steps }) => steps[stepIndex]?.screenPath === screenPath,
      ))
  );
}

/** Whether the open entry draws the marker's entry, its row, or its step. */
function opens(
  catalogue: Catalogue,
  view: ShellView,
  { screenPath, stepIndex }: Scope,
): boolean {
  if (view.kind !== "target") return false;
  const { entry } = view.target;
  if (entry.kind === "use-case")
    return (
      stepIndex !== undefined &&
      entry.steps[stepIndex]?.screenPath === screenPath
    );
  if (stepIndex !== undefined) return false;
  if (entry.path === screenPath) return true;
  const other = catalogue.byPath.get(screenPath);
  return (
    entry.kind === "component" &&
    other?.kind === "component" &&
    parentPath(catalogue, entry) === parentPath(catalogue, other)
  );
}

/** The component whose variant set has an entry's row. */
function parentPath(
  catalogue: Catalogue,
  entry: ShellCatalogueComponent,
): string {
  const parent = branchPoints(catalogue).parentOf(entry);
  return parent && "entry" in parent ? parent.entry.path : entry.path;
}

/**
 * The cause of an unavailable marker. `part` is what the elements or the
 * usage of a readable frame say about its target.
 */
export function markerCause(
  target: MarkerTarget,
  sessions: readonly ShellFrameSession[],
  part: MarkerCause | undefined,
  missing: MissingViewCause,
): MarkerCause {
  if ("unavailable" in target) return "unknown";
  const scope = "element" in target ? target.element : target.instance;
  const frames = sessions.filter((session) =>
    matchesFrameScope(session, scope),
  );
  const shown = frames.find(frameIsShown);
  if (!shown)
    return frames.length
      ? (frames.find(({ layout }) => layout?.away)?.layout?.away ?? "unknown")
      : missing(scope);
  const usage = frameUsageState(shown);
  if (usage.status === "ready") return part ?? "unknown";
  return usage.status === "pending" ? "pending" : "unknown";
}
