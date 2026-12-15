import { useLocalSearchParams } from "expo-router";

import { ProjectPermalinkRoute } from "../../../../src/screens/app/permalink-route";

/** Resolve a project UUID API keys permalink before slug routes. */
export default function ProjectKeysSettingsPermalink() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectPermalinkRoute projectId={projectId} />;
}
