import type { BuildSummary, PublicationSummary } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { branchPath, pullRequestPath } from "../navigation/paths";

/** One reference and the newest attempts its own row carries. */
export interface RefRow {
  ref: PublicationRef;
  title: string;
  /**
   * The branch of the project's repository that the reference stands for,
   * which a thread can have: absent for the pull request of a fork.
   */
  branch?: string;
  author?: string;
  /** The reference's ready publication, if it has one. */
  ready: string | null;
  newest: PublicationSummary | null;
  /** The newest build, for readers with member access; null otherwise. */
  newestBuild: BuildSummary | null;
}

/**
 * Whether a row is the reference the reader is on: a branch of the same name,
 * or a pull request of the same number. A branch named like a pull request's
 * number is still a branch, so the kind decides first.
 */
export function sameReference(
  row: PublicationRef,
  current: PublicationRef | undefined,
): boolean {
  if (current === undefined) return false;
  return row.kind === "branch"
    ? current.kind === "branch" && current.name === row.name
    : current.kind === "pull-request" && current.number === row.number;
}

/** The reference's own address, which resolves to whatever it shows now. */
function alias(
  row: RefRow,
  workspaceSlug: string,
  projectSlug: string,
): string {
  return row.ref.kind === "branch"
    ? branchPath(workspaceSlug, projectSlug, row.ref.name)
    : pullRequestPath(workspaceSlug, projectSlug, row.ref.number);
}

/**
 * Where one reference's row leads: the reference's own address, which
 * resolves to whatever it shows now, so a ready publication still wins over a
 * newer build, and a reference with none opens the stage that the reference
 * order chooses. No row opens a failed attempt: History opens a failure's
 * details.
 */
export function rowTarget(
  row: RefRow,
  workspaceSlug: string,
  projectSlug: string,
): string {
  return alias(row, workspaceSlug, projectSlug);
}
