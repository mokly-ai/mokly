import { useLocalSearchParams } from "expo-router";

import { routedBranch } from "../../../../src/navigation/viewer-path";
import { ProjectViewerRoute } from "../../../../src/screens/app/viewer-route";

/** A branch alias, whose path can end in one of the branch's screens. */
export default function BranchPathViewer() {
  const { workspace, project, branchPath, commit } = useLocalSearchParams<{
    workspace: string;
    project: string;
    branchPath: string[];
    commit?: string;
  }>();
  return (
    <ProjectViewerRoute
      workspaceSlug={workspace}
      projectSlug={project}
      branch={routedBranch(branchPath)}
      commit={commit}
    />
  );
}
