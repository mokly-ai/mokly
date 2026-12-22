import { useLocalSearchParams } from "expo-router";

import { ProjectViewerRoute } from "../../../../src/screens/app/viewer-route";

/**
 * A publication address, which an older link outside the app names, such as an
 * older GitHub check: it leads to the publication's reference at its commit.
 */
export default function PublicationViewer() {
  const { workspace, project, publicationId } = useLocalSearchParams<{
    workspace: string;
    project: string;
    publicationId: string;
  }>();
  return (
    <ProjectViewerRoute
      workspaceSlug={workspace}
      projectSlug={project}
      publicationId={publicationId}
    />
  );
}
