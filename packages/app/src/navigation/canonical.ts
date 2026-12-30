import type { Project } from "../api/types";

import { workspacePath, projectPath } from "./paths";
import { readQuery } from "./query";
import { pagePath } from "./viewer-path";

function tailAfter(pathname: string, segments: number): string {
  const parts = pathname.split("/");
  const tail = parts.slice(segments + 1).join("/");
  return tail.length > 0 ? `/${tail}` : pathname.endsWith("/") ? "/" : "";
}

/** Replace a workspace slug while preserving the complete tail and query. */
export function canonicalWorkspaceAddress(
  pathname: string,
  search: string,
  canonicalSlug: string,
): string {
  return workspacePath(canonicalSlug) + tailAfter(pathname, 1) + search;
}

function segmentAt(pathname: string, index: number): string | undefined {
  const value = pathname.split("/")[index + 1];
  if (value === undefined) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

/** Keep a static/onboarding working page unless its route names this workspace. */
export function canonicalWorkspaceWorkingRoute(
  pathname: string,
  search: string,
  previousSlug: string,
  canonicalSlug: string,
): string {
  return segmentAt(pathname, 0) === previousSlug
    ? canonicalWorkspaceAddress(pathname, search, canonicalSlug)
    : pathname + search;
}

/** Replace both slug segments while preserving the complete tail and query. */
export function canonicalProjectAddress(
  pathname: string,
  search: string,
  canonicalWorkspaceSlug: string,
  canonicalProjectSlug: string,
): string {
  return (
    projectPath(canonicalWorkspaceSlug, canonicalProjectSlug) +
    tailAfter(pathname, 2) +
    search
  );
}

/** Keep a static/onboarding working page unless its route names this project. */
export function canonicalProjectWorkingRoute(
  pathname: string,
  search: string,
  previousWorkspaceSlug: string,
  previousProjectSlug: string,
  canonicalWorkspaceSlug: string,
  canonicalProjectSlug: string,
): string {
  return segmentAt(pathname, 0) === previousWorkspaceSlug &&
    segmentAt(pathname, 1) === previousProjectSlug
    ? canonicalProjectAddress(
        pathname,
        search,
        canonicalWorkspaceSlug,
        canonicalProjectSlug,
      )
    : pathname + search;
}

/** The first segments after a project's own that open its viewer. */
const viewerTails: ReadonlySet<string> = new Set([
  "",
  "branches",
  "pull-requests",
  "publications",
  "builds",
]);

/**
 * Whether a project address, by its slugs or its UUID, opens the viewer alone,
 * which a public project shows to a reader who is not signed in. A screen of
 * the viewer opens what its page opens. Every other tail and a `settings`
 * query open a part that needs an account, and so does a thread, which only a
 * reader with member access can read.
 */
export function opensViewerOnly(pathname: string, search: string): boolean {
  return (
    viewerTails.has(segmentAt(pagePath(pathname), 2) ?? "") &&
    readQuery(search).settings === undefined
  );
}

/** Replace a legacy `/projects/:uuid` prefix with the project's slug prefix. */
export function canonicalProjectPermalink(
  pathname: string,
  search: string,
  project: Project,
): string {
  return (
    projectPath(project.workspaceSlug, project.slug) +
    tailAfter(pathname, 2) +
    search
  );
}
