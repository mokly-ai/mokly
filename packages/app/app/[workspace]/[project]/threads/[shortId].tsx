import { useLocalSearchParams } from "expo-router";

import { ProjectViewerRoute } from "../../../../src/screens/app/viewer-route";

/** One thread in its project's viewer. */
export default function ThreadViewer() {
  const { workspace, project, shortId } = useLocalSearchParams<{
    workspace: string;
    project: string;
    shortId: string;
  }>();
  return (
    <ProjectViewerRoute
      workspaceSlug={workspace}
      projectSlug={project}
      thread={shortId}
    />
  );
}
