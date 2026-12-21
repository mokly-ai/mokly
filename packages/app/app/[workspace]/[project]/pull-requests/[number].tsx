import { useLocalSearchParams } from "expo-router";

import { ProjectViewerRoute } from "../../../../src/screens/app/viewer-route";

/** One pull-request alias in its project's viewer. */
export default function PullRequestViewer() {
  const { workspace, project, number, commit } = useLocalSearchParams<{
    workspace: string;
    project: string;
    number: string;
    commit?: string;
  }>();
  const parsed = Number.parseInt(number ?? "", 10);
  return (
    <ProjectViewerRoute
      workspaceSlug={workspace}
      projectSlug={project}
      commit={commit}
      pullRequestNumber={
        Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
      }
    />
  );
}
