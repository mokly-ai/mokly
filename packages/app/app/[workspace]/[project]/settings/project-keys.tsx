import { useLocalSearchParams } from "expo-router";

import { SettingsRoute } from "../../../../src/settings/layer-screen";

/** The project API keys pane as a durable slug route. */
export default function ProjectKeysSettings() {
  const { workspace, project } = useLocalSearchParams<{
    workspace: string;
    project: string;
  }>();
  return (
    <SettingsRoute
      pane="project-keys"
      workspaceSlug={workspace}
      projectSlug={project}
    />
  );
}
