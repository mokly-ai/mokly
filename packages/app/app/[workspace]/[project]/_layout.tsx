import { Slot, useLocalSearchParams } from "expo-router";

import { ProjectPresenceScope } from "../../../src/presence/scope";

/**
 * Every page of one project: the viewer's addresses, the project's settings
 * and its setup step. They share one presence of the project, which this
 * layout holds while the reader moves between them.
 */
export default function ProjectLayout() {
  const { workspace, project } = useLocalSearchParams<{
    workspace: string;
    project: string;
  }>();
  return (
    <ProjectPresenceScope project={`${workspace}/${project}`}>
      <Slot />
    </ProjectPresenceScope>
  );
}
