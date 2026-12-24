import { useLocalSearchParams } from "expo-router";

import { useExactPermalink } from "../../../src/navigation/use-routed-branch";
import { ProjectPermalinkRoute } from "../../../src/screens/app/permalink-route";

/** Resolve a project UUID permalink with any tail/query to current slugs. */
export default function ProjectPermalinkTail() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  useExactPermalink();
  return <ProjectPermalinkRoute projectId={projectId} />;
}
