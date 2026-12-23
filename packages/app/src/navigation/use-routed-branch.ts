import { useRoute } from "expo-router";

import { routedBranch } from "./viewer-path";

/**
 * The branch that the route's address names, in its path or in its query. The
 * route's own parameters are decoded once, as the address needs.
 * `useLocalSearchParams` decodes them again, so it reads the branch `fix/%41`
 * as `fix/A`.
 */
export function useRoutedBranch(): string | undefined {
  const { branchPath, branch } = (useRoute().params ?? {}) as {
    branchPath?: string[];
    branch?: string | string[];
  };
  if (branchPath !== undefined) return routedBranch(branchPath);
  return typeof branch === "string" ? branch : undefined;
}
