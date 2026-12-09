import { useLocalSearchParams } from "expo-router";

import { OperatorWorkspaceScreen } from "../../../src/operator/workspace";

/** One workspace in the operator section, by its UUID. */
export default function OperatorWorkspace() {
  const { workspaceId } = useLocalSearchParams<{ workspaceId: string }>();
  return <OperatorWorkspaceScreen workspaceId={workspaceId} />;
}
