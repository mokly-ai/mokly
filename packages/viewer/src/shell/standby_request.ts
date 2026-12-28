/**
 * Which links give a standby, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md#frames-with-a-standby).
 * A standby loads only when the shown entry and the link's entry are current
 * screens, and the link opens another screen. A screen variant is a screen.
 */

import type { ShellCatalogueScreen } from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { ShellRoute } from "./routes.js";
import type { StandbyRequest, StandbyRevision } from "./standby_owner.js";

/** The current screen at `path`, if the index holds one. */
export function currentScreen(
  catalogue: Catalogue,
  path: string,
): ShellCatalogueScreen | undefined {
  const entry = catalogue.byPath.get(path);
  if (entry?.kind !== "screen") return;
  if (catalogue.removedEntries.some((record) => record.entry === entry)) return;
  return entry;
}

/** The current screen that a route opens, without a comparison. */
function routedScreen(
  catalogue: Catalogue,
  route: ShellRoute,
): ShellCatalogueScreen | undefined {
  if (route.view.kind !== "target" || route.snapshot || route.comparison)
    return;
  return currentScreen(catalogue, route.view.target.entry.path);
}

/**
 * The `detailId` of the family of the current screen at `path`: its own, or
 * its parent's for a variant. `undefined` when the index holds no current
 * screen there.
 */
export function screenFamily(
  catalogue: Catalogue,
  path: string,
): { detailId: string | undefined } | undefined {
  const screen = currentScreen(catalogue, path);
  if (!screen) return;
  const parent = branchPoints(catalogue).parentOf(screen);
  const family =
    parent === undefined
      ? screen
      : parent.source === "current"
        ? parent.entry
        : undefined;
  return {
    detailId: family && "detailId" in family ? family.detailId : undefined,
  };
}

/** What a revision of `catalogue` says of the screen that waits. */
export function standbyRevision(catalogue: Catalogue): StandbyRevision {
  return {
    deploymentId: catalogue.publicModel.deploymentId,
    family: (path) => screenFamily(catalogue, path),
  };
}

/**
 * The standby that a plain click on a link to `link` would open from the
 * shown route, or `undefined` when it opens none.
 */
export function standbyRequest(
  catalogue: Catalogue,
  shown: ShellRoute,
  link: ShellRoute,
): StandbyRequest | undefined {
  const from = routedScreen(catalogue, shown);
  const to = routedScreen(catalogue, link);
  if (!from || !to || from.path === to.path) return;
  return {
    entryPath: to.path,
    fragment: link.fragment,
    ...(link.viewport ? { viewport: link.viewport } : {}),
    ...(link.colorScheme ? { colorScheme: link.colorScheme } : {}),
    detailId: screenFamily(catalogue, to.path)?.detailId,
    deploymentId: catalogue.publicModel.deploymentId,
  };
}
