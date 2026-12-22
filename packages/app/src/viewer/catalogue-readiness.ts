import type { ApiError } from "../api/errors";

import type { AccessState } from "./access";
import type { SourceState } from "./source-store";

/** The catalogue read of a ready publication, as the stage reads it. */
export type ReadinessCatalogue = Pick<SourceState, "failure"> & {
  read: Pick<SourceState["read"], "status">;
};

/**
 * How far a ready publication's catalogue is: the access exchange, then the
 * index read. `refused` is a refused exchange and `failed` a failed index
 * read: Try again fixes both, because it repeats the exchange and then the
 * read. `blocked` is a browser that keeps
 * the catalogue's cookie out of this page; `version` is a version failure,
 * which only a new source or a reload fixes.
 */
export type CatalogueReadiness =
  | { kind: "opening" }
  | { kind: "ready" }
  | { kind: "refused"; error: ApiError }
  | { kind: "failed" }
  | { kind: "blocked" }
  | { kind: "version"; failure: NonNullable<SourceState["failure"]> };

/**
 * The one rule of a ready publication's catalogue state, which the stage
 * draws and every other list of the catalogue, such as the command palette's
 * Screens, follows.
 */
export function catalogueReadiness(
  access: AccessState,
  catalogue: ReadinessCatalogue,
): CatalogueReadiness {
  if (access.status === "granting") return { kind: "opening" };
  if (access.status === "refused")
    return { kind: "refused", error: access.error };
  if (access.status === "blocked") return { kind: "blocked" };
  if (catalogue.failure) return { kind: "version", failure: catalogue.failure };
  if (catalogue.read.status === "failed") return { kind: "failed" };
  return catalogue.read.status === "ready"
    ? { kind: "ready" }
    : { kind: "opening" };
}
