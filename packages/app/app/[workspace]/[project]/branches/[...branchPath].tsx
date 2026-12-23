import { useLocalSearchParams } from "expo-router";

import { useRoutedBranch } from "../../../../src/navigation/use-routed-branch";
import { ProjectViewerRoute } from "../../../../src/screens/app/viewer-route";

/** A branch alias, whose path can end in one of the branch's screens. */
export default function BranchPathViewer() {
  const branch = useRoutedBranch();
  const { workspace, project, commit } = useLocalSearchParams<{
    workspace: string;
    project: string;
    commit?: string;
  }>();
  return (
    <ProjectViewerRoute
      workspaceSlug={workspace}
      projectSlug={project}
      branch={branch}
      commit={commit}
    />
  );
}
