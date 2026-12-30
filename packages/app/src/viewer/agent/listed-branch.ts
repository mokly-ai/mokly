import { listStartBranches } from "../../data/agent-branches";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { searchPage } from "../threads/branches";

/**
 * Whether a branch with no sessions is a branch that Claude can work on: only
 * when the start branches route lists that exact name, on the first page of a
 * search for it, which lists the exact name directly after the default
 * branch. A branch that GitHub deleted and a branch that only an upload named
 * are not listed. It reads only while `enabled`.
 */
export function useListedBranch(input: {
  projectId: string;
  name: string | undefined;
  enabled: boolean;
}): { state: Resource<boolean>; reload: () => void } {
  const { projectId, name = "", enabled } = input;
  return useResource(
    async () => {
      const page = await searchPage(
        listStartBranches(projectId, { search: name }),
      );
      return page.items.some((branch) => branch.name === name);
    },
    "listed-branch:" + projectId + ":" + name,
    enabled && name !== "",
  );
}
