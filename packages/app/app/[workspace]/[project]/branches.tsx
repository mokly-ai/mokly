import { useLocalSearchParams } from "expo-router";

import { useRoutedBranch } from "../../../src/navigation/use-routed-branch";
import { ProjectViewerRoute } from "../../../src/screens/app/viewer-route";

/**
 * A branch alias whose query names the branch: a name that no path holds, or an
 * earlier link, which the viewer then moves to the path form.
 */
export default function BranchViewer() {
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
