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

/**
 * Whether the reader can have a view sandbox of `reference`, as
 * `viewer-chrome-live-stage.md` gives it: the reader can, and a pull request
 * is open and from the project's repository. A pull request whose row is not
 * read yet gets none.
 */
export function canStartLive(input: {
  viewSandbox: boolean | undefined;
  project: Pick<Project, "repositoryConnected" | "publishingAllowed">;
  reference: PublicationRef | undefined;
  /** The row of the reference, which says how a pull request stands. */
  row: ReferenceRow | undefined;
}): boolean {
  const { project, reference, row } = input;
  if (!readerCanStartLive(input.viewSandbox, project)) return false;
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
