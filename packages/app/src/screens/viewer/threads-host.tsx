import { useRouter } from "expo-router";
import { useCallback } from "react";
import type { ReactNode } from "react";

import type {
  Project,
  Publication,
  PullRequest,
  Session,
} from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import type { CreatedThread, Thread } from "../../data/threads";
import type { Resource } from "../../data/use-resource";
import { useCompact } from "../../layout/viewport";
import { currentSearch } from "../../navigation/address";
import { useLateMove } from "../../navigation/late-move";
import { threadPath } from "../../navigation/paths";
import { carryAgentTab, handOffStart } from "../../viewer/agent/start-handoff";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { startedHref } from "../../viewer/carried-address";
import type { ViewerEntry } from "../../viewer/entry";
import type { ThreadPlace } from "../../viewer/panels/threads-read";
import { ThreadSheet } from "../../viewer/threads/row-menu";
import { useProjectThreads } from "../../viewer/threads/scope";
import type { ProjectThreads } from "../../viewer/threads/scope";
import {
  branchOf,
  followedProject,
  showsThreads,
  threadOfBranch,
} from "../../viewer/threads/shown";
import type {
  NewThreadPlace,
  ThreadsPanelInput,
} from "../../viewer/threads/threads-panel";

import type { ShownThread } from "./subject";

/** The threads of the project, with the one that the viewer shows. */
export interface ViewerThreads {
  threads: ProjectThreads;
  /** The branch of the repository that the viewer shows, if any. */
  branch: string | undefined;
  /** Whether a read of the address or of its pull request decides it. */
  branchReading: boolean;
  /** The thread that the address names, or the active one of the branch. */
  thread: Thread | undefined;
  /** What the chrome says of that thread. */
  shown: ShownThread | undefined;
}

/** Follow the project's threads, and find the one that the viewer shows. */
export function useViewerThreads(input: {
  session: Session | undefined;
  project: Project;
  /** The thread that the address names. */
  addressed: Thread | undefined;
  publicationRef: PublicationRef | undefined;
  entry: ViewerEntry;
  publication: Publication | undefined;
  pullRequest: PullRequest | undefined;
  /** The list that `pullRequest` comes from, at a pull request's address. */
  pullRequests: Resource<unknown> | undefined;
}): ViewerThreads {
  const { session, project, addressed, publicationRef, entry } = input;
  const threads = useProjectThreads(followedProject(session, project));
  const branch =
    addressed?.branch ??
    branchOf(publicationRef, input.publication, input.pullRequest);
  const thread = addressed ?? threadOfBranch(threads.state, branch);
  return {
    threads,
    branch,
    branchReading:
      branch === undefined &&
      (publicationRef?.kind === "pull-request"
        ? input.pullRequests?.status === "loading"
        : entry.kind === "loading" || entry.kind === "redirect"),
    thread,
    shown: thread && {
      title: thread.title,
      reference:
        publicationRef?.kind === "pull-request"
          ? "#" + publicationRef.number
          : thread.branch,
    },
  };
}

/**
 * The Threads panel of the viewer, for a reader who has it, and the sheet of
 * a thread's menu on a touch viewport. A row carries the Agent tab to its
 * thread while the tab is current. The row of the shown branch leads nowhere
 * at the reference's own address, so a press keeps the reader's screen.
 */
export function useThreadsHost(input: {
  session: Session | undefined;
  project: Project;
  shown: ViewerThreads;
  /**
   * The reference whose own address this is: at one commit, publication or
   * build, the row of the shown branch leads back to the reference.
   */
  addressRef: PublicationRef | undefined;
  newThread: NewThreadPlace;
  follow: (href: string) => void;
  onFollowAgent: ((branch: string) => void) | undefined;
}): {
  panel: ThreadsPanelInput | undefined;
  /** What the command palette lists of the threads. */
  palettePlace: ThreadPlace | undefined;
  sheet: ReactNode;
} {
  const { session, project, shown, follow, onFollowAgent } = input;
  const { threads, branch } = shown;
  const touch = useCompact();
  const here = input.addressRef === undefined ? undefined : branch;
  const onOpen = useCallback(
    (href: string, opened: string) => {
      if (opened === here) return;
      onFollowAgent?.(opened);
      follow(href);
    },
    [here, follow, onFollowAgent],
  );
  const { defaultBranch } = project;
  if (defaultBranch === null || !showsThreads(session, project, threads.state))
    return { panel: undefined, palettePlace: undefined, sheet: undefined };
  const { control, state } = threads;
  const opened =
    touch && control && control.kind !== "rename" && state.status === "ready"
      ? state.value.find((thread) => thread.id === control.thread)
      : undefined;
  return {
    panel: {
      project,
      threads,
      onOpen,
      defaultBranch,
      branch,
      newThread: input.newThread,
    },
    palettePlace: {
      threads,
      defaultBranch,
      shown: shown.thread?.id,
      canOpen: project.canStartAgents,
    },
    sheet: opened && control && control.kind !== "rename" && (
      <ThreadSheet
        thread={opened}
        kind={control.kind}
        writes={{ projectId: project.id, threads }}
      />
    ),
  };
}

/**
 * Show the thread that the New thread box made, with the reader's screen, for
 * a reader who is still on the page. A first message shows its session in the
 * Agent tab, and a title alone keeps the tab while it is current.
 */
export function useCreatedThread(
  project: Project,
  threads: ProjectThreads,
  agent: Pick<ViewerAgent, "current">,
): (created: CreatedThread) => void {
  const router = useRouter();
  const move = useLateMove();
  const { put } = threads;
  const { current } = agent;
  return useCallback(
    ({ thread, branch, session }: CreatedThread) => {
      put(thread);
      move(() => {
        if (branch !== null && session !== null)
          handOffStart({ branch, session });
        else if (current) carryAgentTab(project.id, thread.branch);
        const address = threadPath(
          project.workspaceSlug,
          project.slug,
          thread.shortId,
        );
        const { pathname } = window.location;
        router.push(startedHref(address, pathname, currentSearch()));
      });
    },
    [router, move, put, current, project],
  );
}
