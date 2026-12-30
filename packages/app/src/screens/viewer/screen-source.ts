import type { Project, PullRequest, Session } from "../../api/types";
import type { PagedItems } from "../../data/publications";
import type { Thread } from "../../data/threads";
import type { Resource } from "../../data/use-resource";
import { shownRef } from "../../viewer/entry-parts";
import { memberAccess } from "../../viewer/member-access";
import { shareTarget } from "../../viewer/share-target";

import { useViewerAddressState } from "./address-state";
import { useCommitHandoff } from "./commit-handoff";
import { useScreenEntry } from "./screen-entry";
import type { NamedAddress } from "./screen-entry";
import { stageKey } from "./stage-key";
import { useViewerBuild } from "./viewer-build";
import { useViewerCatalogue } from "./viewer-catalogue";

/**
 * What the viewer screen's address leads to: its entry with the reference
 * that the viewer shows, the catalogue and the build of that entry, the
 * address that Share copies, and the viewer's own state in the address.
 */
export function useScreenSource(input: {
  session: Session | undefined;
  project: Project;
  named: NamedAddress;
  /** The thread that the address names. */
  thread: Thread | undefined;
  pullRequests: Resource<PagedItems<PullRequest>> | undefined;
  holdReady: boolean;
}) {
  const { session, project, named } = input;
  const screen = useScreenEntry({
    session,
    project,
    named,
    pullRequests: input.pullRequests,
  });
  const { entry } = screen;
  const publicationRef = shownRef(named.ref, entry);
  const key = stageKey(project.id, named);
  const change = useCommitHandoff(key);
  const catalogue = useViewerCatalogue(
    project,
    entry,
    input.holdReady,
    screen.liveScreens,
    screen.liveStart,
    { key, reference: publicationRef, handoff: change },
  );
  const { publication } = catalogue;
  const member =
    entry.kind === "agent-branch" || memberAccess(session, project);
  const build = useViewerBuild(project.id, entry, screen.reload, member);
  const share = shareTarget({
    entry,
    project,
    thread: input.thread?.shortId,
    address: named,
    build: build.read,
  });
  const address = useViewerAddressState(
    entry,
    publication,
    share,
    build,
    session !== undefined,
  );
  return {
    screen,
    publicationRef,
    key,
    change,
    catalogue,
    member,
    build,
    share,
    address,
  };
}
