import { useRoute } from "expo-router";

import { routedBranch } from "./viewer-path";

/**
 * The route's own parameters, decoded once, as an address needs.
 * `useLocalSearchParams` decodes them again, so it reads the branch `fix/%41`
 * as `fix/A`.
 */
function useRouteParameters(): Record<string, unknown> {
  return (useRoute().params ?? {}) as Record<string, unknown>;
}

/** The branch that the path of a `branches/[...branchPath]` address names. */
export function usePathBranch(): string | undefined {
  return routedBranch(useRouteParameters().branchPath as string[]);
}

/** The branch that a query names once. Any other value names no branch. */
export function useQueryBranch(): string | undefined {
  const { branch } = useRouteParameters();
  return typeof branch === "string" && branch !== "" ? branch : undefined;
}
