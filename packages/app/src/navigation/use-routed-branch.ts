import { useRoute } from "expo-router";
import { useLayoutEffect } from "react";

import { holdRouterPath } from "./router-path";
import { routedBranch } from "./viewer-path";

/**
 * The route's own parameters, decoded once, as an address needs.
 * `useLocalSearchParams` decodes them again, so it reads the branch `fix/%41`
 * as `fix/A`.
 */
function useRouteParameters(): Record<string, unknown> {
  return (useRoute().params ?? {}) as Record<string, unknown>;
}

/** Hold the escapes of a path before the router writes it, after this effect. */
function useExactPath(before: string[], parts: string[]): void {
  useLayoutEffect(() => holdRouterPath(before, parts));
}

/** Keep the address of a `projects/[projectId]/[...rest]` permalink exact. */
export function useExactPermalink(): void {
  const { projectId, rest } = useRouteParameters();
  useExactPath(["projects", projectId as string], rest as string[]);
}

/** The branch that a query names once. Any other value names no branch. */
export function useQueryBranch(): string | undefined {
  const { branch } = useRouteParameters();
  return typeof branch === "string" && branch !== "" ? branch : undefined;
}

/** The branch that the path of a `branches/[...branchPath]` address names. */
export function usePathBranch(): string | undefined {
  const { workspace, project, branchPath } = useRouteParameters();
  const parts = branchPath as string[];
  useExactPath([workspace as string, project as string, "branches"], parts);
  return routedBranch(parts);
}
