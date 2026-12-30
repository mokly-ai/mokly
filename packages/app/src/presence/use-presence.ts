import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useAddress } from "../navigation/address";
import { currentNavigation } from "../navigation/navigation-id";

import { documentPresence } from "./document";
import type { PresenceHost } from "./follow-session";
import type { ReaderPlace } from "./place";
import { usePresenceHolder } from "./scope";
import { emptyBar } from "./snapshots";
import type { PresenceBar } from "./snapshots";
import type { ProjectPresence } from "./store";

/**
 * The project's presence on a page of the project. Only a member gets a
 * socket, so a reader without member access takes no part. The layout route
 * of the project's pages holds the presence, so a page that closes lets
 * nothing go, and a page outside the project's pages takes no part.
 */
export function useProjectPresence(
  projectId: string,
  reader: string | undefined,
  member: boolean,
): ProjectPresence | undefined {
  const holder = usePresenceHolder();
  const [, holding] = useState<ProjectPresence>();
  const admitted = reader !== undefined && member;
  useEffect(() => {
    if (holder && admitted) holding(holder.hold(projectId, reader));
  }, [holder, projectId, reader, admitted]);
  return holder && admitted
    ? documentPresence.peek(projectId, reader)
    : undefined;
}

const noChanges = () => () => undefined;
const noPeople = () => emptyBar;

/** What the bar shows of the other people. */
export function usePresenceBar(
  presence: ProjectPresence | undefined,
): PresenceBar {
  return useSyncExternalStore(
    presence?.subscribe ?? noChanges,
    presence?.bar ?? noPeople,
    noPeople,
  );
}

/**
 * Tell presence where the reader's page is and which navigation opened it, and
 * that a page that goes has no place.
 */
export function usePresencePlace(
  presence: ProjectPresence | undefined,
  place: ReaderPlace | undefined,
) {
  const { navigation } = useAddress();
  useEffect(
    () => presence?.place(place, navigation),
    [presence, place, navigation],
  );
  useEffect(
    () => () => presence?.place(undefined, currentNavigation()),
    [presence],
  );
}

/**
 * Tell presence where the reader's page is, and let presence open a person's
 * place: `navigate` opens the reference at its commit, and the screen, the
 * viewport and the scheme of the place, as the navigation that it gets.
 */
export function usePresencePage(
  presence: ProjectPresence | undefined,
  place: ReaderPlace | undefined,
  navigate: PresenceHost["navigate"],
) {
  usePresencePlace(presence, place);
  const opens = useRef(navigate);
  useEffect(() => {
    opens.current = navigate;
  });
  useEffect(
    () => presence?.attach({ navigate: (...to) => opens.current(...to) }),
    [presence],
  );
}
