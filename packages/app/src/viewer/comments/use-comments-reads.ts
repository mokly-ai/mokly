import { useEffect, useMemo, useState } from "react";

import type {
  Project,
  Publication,
  PullRequest,
  Session,
} from "../../api/types";
import { listScreenThreads } from "../../data/comments";
import type { Thread } from "../../data/comments";
import { everyPullRequest } from "../../data/publications";
import { everyEntry, pathEntry } from "../../data/thread-entry";
import { useResource } from "../../data/use-resource";
import { useThreadWatch } from "../../data/use-thread-watch";
import type { ThreadWatchRead } from "../../data/use-thread-watch";

import { commentsAccess, probeAnswer } from "./access";
import { useThreadAddress } from "./address";
import type { ThreadAddress } from "./address";
import { threadHome } from "./entries";
import type { CommentEntries } from "./entries";
import { useOpenThread } from "./use-open-thread";

/** What the comments know of the shown publication and its reader. */
export interface CommentsReads {
  /** Whether the reader sees comments here. */
  shown: boolean;
  address: ThreadAddress;
  /** The one watch of the shown screen's threads. */
  watch: ThreadWatchRead;
  /** The open thread of the address. */
  thread: Thread | undefined;
}

/**
 * The access to the comments, the one watch and the open thread of the
 * address. The watch follows the shown screen while the app shows comments, and
 * its first read is the probe of a reader whose member access no other read
 * proves. On the catalogue's home, which shows no screen, an address with a
 * thread follows every thread of the publication, which also probes and which
 * gives the thread its screen.
 */
export function useCommentsReads(input: {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  publication: Publication | undefined;
  agentStage: boolean;
  entries: CommentEntries;
  screen: string | undefined;
  pathname: string;
  /** Whether the Comments tab is the right panel's current tab. */
  current: boolean;
  selectScreen: (screen: string) => void;
}): CommentsReads {
  const { project, publication, entries, screen } = input;
  const [probe, setProbe] = useState<{ project: string; member: boolean }>();
  const answered =
    probe?.project !== project.id
      ? undefined
      : probe.member
        ? ("member" as const)
        : ("none" as const);
  const access = commentsAccess({ ...input, probe: answered });
  const address = useThreadAddress(input.pathname);
  const named = address.thread !== undefined;
  const following =
    screen === undefined
      ? access !== "hidden" && named
      : access === "probing" ||
        (access === "shown" && (input.current || named));
  const branch = publication?.branch ?? undefined;
  const publicationId = publication?.id;
  const scope = useMemo(
    () =>
      publicationId === undefined
        ? undefined
        : { projectId: project.id, publicationId },
    [project.id, publicationId],
  );
  const watch = useThreadWatch(
    following && scope !== undefined && branch !== undefined
      ? {
          ...scope,
          branch,
          entry:
            screen === undefined
              ? everyEntry
              : (entries.get(screen)?.threads ?? pathEntry(screen)),
        }
      : undefined,
  );
  const said = probeAnswer(watch.state);
  useEffect(() => {
    if (said !== undefined && access === "probing")
      setProbe({ project: project.id, member: said === "member" });
  }, [said, access, project.id]);

  const shown = access === "shown";
  const thread = useOpenThread({
    address,
    refused: said === "none" || answered === "none",
    list: shown ? watch.state : undefined,
    scope,
    screen,
    home: ({ anchor }) => threadHome(entries, anchor, screen),
    selectScreen: input.selectScreen,
    refresh: watch.refresh,
    read: listScreenThreads,
  });
  return { shown, address, watch, thread };
}

/**
 * The state that closes the composer of the list, for a reader who cannot
 * comment on the shown publication: of the pull request that this publication
 * names. The address can name another one, whose state says nothing here, so
 * the viewer then reads the state.
 */
export function useReadOnlyState(input: {
  project: Project;
  publication: Publication | undefined;
  /** The pull request that the address names. */
  pullRequest: Pick<PullRequest, "number" | "state"> | undefined;
  shown: boolean;
}): "merged" | "closed" | null {
  const { project, publication } = input;
  const number =
    publication?.canComment === false
      ? publication.pullRequest?.number
      : undefined;
  const addressed =
    input.pullRequest?.number === number ? input.pullRequest : undefined;
  const pulls = useResource(
    () => everyPullRequest(project.id),
    "comments-pulls:" + project.id,
    input.shown && number !== undefined && addressed === undefined,
  );
  if (number === undefined) return null;
  const pull =
    addressed ??
    (pulls.state.status === "ready"
      ? pulls.state.value.items.find((pull) => pull.number === number)
      : undefined);
  const state = pull?.state;
  return state === "merged" || state === "closed" ? state : null;
}
