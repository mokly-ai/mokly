import type { Project } from "../api/types";
import type { PublicationRef } from "../data/publications";

import type { ReferenceRow } from "./reference-stage";
import { closedState, fromFork } from "./resolution";

/**
 * Whether the deployment and the project give the reader view sandboxes:
 * the deployment runs branch sandboxes, the project's repository is
 * connected and its plan publishes. A reader gets none while no
 * configuration answer says that the deployment runs them.
 */
export function readerCanStartLive(
  viewSandbox: boolean | undefined,
  project: Pick<Project, "repositoryConnected" | "publishingAllowed">,
): boolean {
  return (
    viewSandbox === true &&
    project.repositoryConnected &&
    project.publishingAllowed
  );
}

/** A pull request needs an open row from the same repository. */
export function referenceCanStartLive(
  reference: PublicationRef | undefined,
  row: ReferenceRow | undefined,
): boolean {
  if (reference === undefined) return false;
  if (reference.kind === "branch") return true;
  if (
    row === undefined ||
    !("number" in row) ||
    row.number !== reference.number
  )
    return false;
  return closedState(row) === undefined && !fromFork(row);
}
