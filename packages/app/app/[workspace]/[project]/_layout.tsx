import { Slot, useLocalSearchParams } from "expo-router";

import { ProjectPresenceScope } from "../../../src/presence/scope";
import { useSession } from "../../../src/session/context";
import { KeptPaletteReadsScope } from "../../../src/viewer/panels/kept-reads";
import { ProjectListScope } from "../../../src/viewer/panels/project-list";
import { ProjectThreadsScope } from "../../../src/viewer/threads/scope";

/**
 * Every page of one project: the viewer's addresses, the project's settings
 * and its setup step. They share one presence of the project, the kept
 * answers of the command palette's reads, the project list and the project's
 * threads, which this layout holds while the reader moves between them. All
 * of them belong to the signed-in reader, so none outlives a sign-out.
 */
export default function ProjectLayout() {
  const { workspace, project } = useLocalSearchParams<{
    workspace: string;
    project: string;
  }>();
  const { state } = useSession();
  const reader =
    state.status === "signed-in" ? state.session.user.id : undefined;
  return (
    <ProjectPresenceScope project={`${workspace}/${project}`} reader={reader}>
      <KeptPaletteReadsScope reader={reader}>
        <ProjectListScope reader={reader}>
          <ProjectThreadsScope reader={reader}>
            <Slot />
          </ProjectThreadsScope>
        </ProjectListScope>
      </KeptPaletteReadsScope>
    </ProjectPresenceScope>
  );
}
