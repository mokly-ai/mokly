import { Slot, useLocalSearchParams } from "expo-router";

import { ProjectPresenceScope } from "../../../src/presence/scope";
import { useSession } from "../../../src/session/context";
import { KeptPaletteReadsScope } from "../../../src/viewer/panels/kept-reads";

/**
 * Every page of one project: the viewer's addresses, the project's settings
 * and its setup step. They share one presence of the project and the kept
 * answers of the command palette's reads, which this layout holds while the
 * reader moves between them. Both belong to the signed-in reader, so neither
 * outlives a sign-out.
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
        <Slot />
      </KeptPaletteReadsScope>
    </ProjectPresenceScope>
  );
}
