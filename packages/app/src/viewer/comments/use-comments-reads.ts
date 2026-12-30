import { useEffect, useMemo, useState } from "react";

import type { Project, PullRequest, Session } from "../../api/types";
import { everyEntry, pathEntry } from "../../data/comment-thread-entry";
import { listScreenCommentThreads } from "../../data/comments";
import type {
  CommentThread,
  CommentThreadReference,
} from "../../data/comments";
import { everyPullRequest } from "../../data/publications";
import { useCommentThreadWatch } from "../../data/use-comment-thread-watch";
import type {
  ThreadWatchRead,
  ThreadWatchScope,
} from "../../data/use-comment-thread-watch";
import { useResource } from "../../data/use-resource";
import type { ShownCommit } from "../shown-commit";

import { commentsAccess, probeAnswer } from "./access";
import { useThreadAddress } from "./address";
import type { ThreadAddress } from "./address";
import { noCommentEntries, threadHome } from "./entries";
import type { CommentEntriesRead } from "./entries";
import { useOpenThread } from "./use-open-thread";

/** What the comments know of the shown screens and their reader. */
export interface CommentsReads {
  /** Whether the reader sees comments here. */
  shown: boolean;
  address: ThreadAddress;
  /** The one watch of the shown screen's threads. */
  watch: ThreadWatchRead;
  /** The open thread of the address. */
  thread: CommentThread | undefined;
  /** The project and reference of the address, whose threads the list holds. */
  scope: Omit<ThreadWatchScope, "entry"> | undefined;
}

/**
 * The access to the comments, the one watch and the open thread of the
 * address. The watch follows the shown screen while the app shows comments, and
 * its first read is the probe of a reader whose member access no other read
 * proves. On the catalogue's home, which shows no screen, an address with a
 * thread follows every thread of the reference, which also probes and which
 * gives the thread its screen.
 */
export function useCommentsReads(input: {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  /** The reference and the commit of the shown screens. */
  shown: ShownCommit | null | undefined;
  entries: CommentEntriesRead;
  screen: string | undefined;
  pathname: string;
  /** Whether the Comments tab is the right panel's current tab. */
  current: boolean;
  selectScreen: (screen: string) => void;
}): CommentsReads {
  const { project, shown: place, screen } = input;
  const pending = input.entries.status === "pending";
  const entries =
    input.entries.status === "ready" ? input.entries.entries : noCommentEntries;
  const [probe, setProbe] = useState<{ project: string; member: boolean }>();
  const answered =
    probe?.project !== project.id
      ? undefined
      : probe.member
        ? ("member" as const)
        : ("none" as const);
  const access = commentsAccess({
    session: input.session,
    project,
    commit: place?.commit,
    agentStage: place?.agentBranch === true,
    probe: answered,
  });
  const address = useThreadAddress(input.pathname);
  const named = address.thread !== undefined;
  const following =
    screen === undefined
      ? access !== "hidden" && named
      : access === "probing" ||
        (access === "shown" && (input.current || named));
  const branch = place?.branch;
  const number = place?.pullRequest ?? undefined;
  const scope = useMemo((): Omit<ThreadWatchScope, "entry"> | undefined => {
    if (branch === undefined) return undefined;
    return {
      projectId: project.id,
      branch,
      reference:
        number === undefined
          ? { kind: "branch", name: branch }
          : { kind: "pull-request", number },
    };
  }, [project.id, branch, number]);
  const watch = useCommentThreadWatch(
    !pending && following && scope !== undefined
      ? {
          ...scope,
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
    pending,
    failed: input.entries.status === "failed",
    scope,
    screen,
    home: ({ anchor }) => threadHome(entries, anchor, screen),
    selectScreen: input.selectScreen,
    refresh: watch.refresh,
    read: listScreenCommentThreads,
  });
  return { shown, address, watch, thread, scope };
}

/**
 * The state of the pull request that the address names, from its row in
 * `listPullRequests`: the route's row when it holds that pull request, else
 * the viewer's own read of the list.
 */
export function useCommentPullState(input: {
  project: Project;
  reference: CommentThreadReference | undefined;
  /** The pull request that the address names. */
  pullRequest: Pick<PullRequest, "number" | "state"> | undefined;
  shown: boolean;
}): PullRequest["state"] | undefined {
  const { project, reference } = input;
  const number =
    reference?.kind === "pull-request" ? reference.number : undefined;
  const addressed =
    input.pullRequest?.number === number ? input.pullRequest : undefined;
  const pulls = useResource(
    () => everyPullRequest(project.id),
    "comments-pulls:" + project.id,
    input.shown && number !== undefined && addressed === undefined,
  );
  if (number === undefined) return undefined;
  const pull =
    addressed ??
    (pulls.state.status === "ready"
      ? pulls.state.value.items.find((pull) => pull.number === number)
      : undefined);
  return pull?.state;
}
