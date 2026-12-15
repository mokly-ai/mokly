import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { documentPresence } from "./document";
import { createPresenceHolder } from "./holder";
import type { PresenceHolder } from "./holder";
import type { ProjectPresence } from "./store";

const PresenceHolderContext = createContext<
  PresenceHolder<ProjectPresence> | undefined
>(undefined);

/**
 * The project's presence for every page of the project: the layout route of
 * `[workspace]/[project]` mounts this scope, so a move between the project's
 * pages keeps one presence, also onto a page without a viewer. The scope lets
 * the presence go when the reader leaves the project's pages, and when the
 * address names another project, so a page that cannot read that project
 * keeps the reader in no earlier one.
 */
export function ProjectPresenceScope({
  project,
  children,
}: {
  /** The project that the address names, such as `acme/web`. */
  project: string;
  children: ReactNode;
}) {
  const [holder] = useState(() => createPresenceHolder(documentPresence));
  useEffect(() => () => holder.release(), [holder, project]);
  return (
    <PresenceHolderContext.Provider value={holder}>
      {children}
    </PresenceHolderContext.Provider>
  );
}

/** The holder of the project's pages, or undefined outside them. */
export function usePresenceHolder():
  PresenceHolder<ProjectPresence> | undefined {
  return useContext(PresenceHolderContext);
}
