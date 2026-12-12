import { useLocalSearchParams } from "expo-router";

import { SettingsRoute } from "../../../../src/settings/layer-screen";

/** The workspace's Agents pane as a durable workspace-slug route. */
export default function WorkspaceAgentsSettings() {
  const { workspace } = useLocalSearchParams<{ workspace: string }>();
  return <SettingsRoute pane="workspace-agents" workspaceSlug={workspace} />;
}
