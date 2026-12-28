/** Route-owned workspace entry and its component evidence parent. */

import type {
  ShellCatalogueComponent,
  ShellCatalogueVariant,
  ShellCatalogueScreen,
  ShellCatalogueRoutedEntry,
} from "../catalogue/scoped_types.js";
import { isComponentVariant } from "../catalogue/variants.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { WorkspaceData } from "./workspace_data.js";

/** A routed entry that renders through the shared workspace. */
export type WorkspaceEntry = Extract<
  ShellCatalogueRoutedEntry,
  { kind: "component" | "screen" }
>;
export type WorkspaceEvidenceEntry =
  ShellCatalogueComponent | ShellCatalogueVariant | ShellCatalogueScreen;

/** A variant's eligible current or removed parent entry, if the lookup has one. */
function parentEntry(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
): ShellCatalogueRoutedEntry | undefined {
  const parent = branchPoints(catalogue).parentOf(entry);
  return parent && parent.source !== "title" ? parent.entry : undefined;
}

/**
 * The identity a routed workspace mounts under. A component variant shares
 * its resolved parent's workspace, so moving between siblings keeps the
 * workspace state; any other entry, and a variant without an eligible parent,
 * mounts under its own path.
 */
export function workspaceKey(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
): string {
  if (entry.kind !== "component" || !isComponentVariant(entry))
    return entry.path;
  return parentEntry(catalogue, entry)?.path ?? entry.path;
}

/** The React key that every current screen's workspace shares. */
const CURRENT_SCREEN = "\u0000screen";

/**
 * The identity that the routed workspace mounts under. Every current
 * screen shares one, so the workspace and each frame cell stay mounted
 * between two screens, and the old `<iframe>` does not move. The handoff to
 * the new page's `<iframe>` is in `frame_elements.ts`. A component keeps its `workspaceKey`, and a removed entry
 * its own path, so a switch to or from one starts each frame empty. The
 * state of one entry resets by its `workspaceKey`, under `entry_owner.ts`.
 */
export function workspaceIdentity(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
): string {
  const current =
    entry.kind === "screen" &&
    !catalogue.publicModel.removedEntries.some((item) => item.entry === entry);
  return current ? CURRENT_SCREEN : workspaceKey(catalogue, entry);
}

/**
 * Parent component evidence, or the routed entry's own evidence identity: a
 * screen, or a variant without an eligible parent. A component parent always
 * has `data.component`.
 */
export function workspaceEvidenceEntry(
  data: WorkspaceData,
): WorkspaceEvidenceEntry {
  return data.component ?? data.entry;
}
