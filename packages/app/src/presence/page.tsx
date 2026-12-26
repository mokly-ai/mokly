import type { Project, Session } from "../api/types";
import { memberAccess } from "../viewer/member-access";

import { noPlace } from "./place";
import { usePresencePlace, useProjectPresence } from "./use-presence";

/**
 * A page of a project that shows no screens, such as the project's
 * settings on a compact surface or the setup step: the reader stays present,
 * and the others see the reader with no place, so they offer no Go to and no
 * Follow.
 */
export function PresenceWithoutPlace({
  session,
  project,
}: {
  session: Session | undefined;
  project: Project;
}) {
  const presence = useProjectPresence(
    project.id,
    session?.user.id,
    memberAccess(session, project),
  );
  usePresencePlace(presence, noPlace);
  return null;
}
