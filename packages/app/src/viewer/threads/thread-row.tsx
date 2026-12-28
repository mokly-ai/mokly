import { useLayoutEffect, useRef } from "react";

import { formError } from "../../api/form-error";
import type { Project } from "../../api/types";
import { AgentIcon } from "../../components/agent-icons";
import { AppLink } from "../../components/app-link";
import { writeFailure } from "../../components/write-failure";
import type { Thread } from "../../data/threads";
import { threadPath } from "../../navigation/paths";
import { personColor } from "../../presence/colors";
import { PersonAvatar } from "../presence-avatar";

import { threadAge } from "./age";
import { threadCopy } from "./copy";
import { ThreadMenu } from "./row-menu";
import type { ThreadWrites } from "./row-menu";
import { RowTitleField } from "./row-title";
import type { ProjectThreads } from "./scope";

/** Where the rows of the panel lead, and what a row changes. */
export interface ThreadRowPlace {
  project: Project;
  threads: ProjectThreads;
  /** Go to a row's address, which shows this branch. */
  onOpen: (href: string, branch: string) => void;
}

/** The avatar of the person who made the thread, or an empty one. */
function Maker({ thread }: { thread: Thread }) {
  const { createdById: id, createdByName: name } = thread;
  return (
    <span className="fo-thread-lead" title={name ?? undefined}>
      {id !== null && name !== null ? (
        <PersonAvatar person={{ name, color: personColor(id) }} size="thread" />
      ) : (
        <span
          className="fo-canvas-avatar fo-presence-avatar fo-presence-thread"
          aria-hidden="true"
        />
      )}
    </span>
  );
}

/** The working glyph while Claude runs a turn, else the age of the thread. */
function RowEnd({ thread, now }: { thread: Thread; now: number }) {
  if (!thread.working)
    return (
      <span className="fo-thread-time">
        {threadAge(thread.activityAt, now)}
      </span>
    );
  return (
    <span className="fo-thread-working">
      <AgentIcon name="running" size={13} />
      <span className="fo-sr-only">{threadCopy.working}</span>
    </span>
  );
}

/** What a refused change says over its row, and nothing without one. */
function refusal(threads: ProjectThreads, thread: Thread) {
  const error = threads.failures.get(thread.id);
  const cause =
    error &&
    formError(error, {
      "thread-branch-taken": { field: "branch", says: threadCopy.branchTaken },
    }).message;
  return { error, cause };
}

/**
 * The row of one thread: its avatar, its title, and the time since its newest
 * activity, whose place the row's menu takes for a reader who can change
 * threads. Rename puts the title's field in the row. A refused change stands
 * over the row that it brought back.
 */
export function ThreadRow({
  thread,
  current,
  now,
  input,
}: {
  thread: Thread;
  current: boolean;
  now: number;
  input: ThreadRowPlace;
}) {
  const { project, threads } = input;
  const link = useRef<HTMLAnchorElement>(null);
  const back = useRef(false);
  const kind =
    threads.control?.thread === thread.id ? threads.control.kind : undefined;
  const renaming = kind === "rename";
  useLayoutEffect(() => {
    if (renaming || !back.current) return;
    back.current = false;
    link.current?.focus({ preventScroll: true });
  }, [renaming]);
  const { error, cause } = refusal(threads, thread);
  const href = threadPath(project.workspaceSlug, project.slug, thread.shortId);
  const writes: ThreadWrites = { projectId: project.id, threads };
  const open = kind === "menu" || kind === "branch";
  const row = renaming ? (
    <div className="fo-thread-row" aria-current={current ? "page" : undefined}>
      <Maker thread={thread} />
      <RowTitleField
        title={thread.title}
        onRename={(title) => threads.change(thread.id, { title })}
        onEnd={(toRow) => {
          back.current = toRow;
          threads.setControl(undefined);
        }}
      />
    </div>
  ) : (
    <div className="fo-thread-line">
      <AppLink
        linkRef={link}
        className="fo-thread-row"
        href={href}
        title={thread.title + ", " + thread.branch}
        current={current}
        onPress={() => input.onOpen(href, thread.branch)}
      >
        <Maker thread={thread} />
        <span className="fo-thread-name" dir="auto">
          {thread.title}
        </span>
        <RowEnd thread={thread} now={now} />
      </AppLink>
      {project.canStartAgents && <ThreadMenu thread={thread} writes={writes} />}
    </div>
  );
  return (
    <li className={"fo-thread" + (open ? " fo-thread-with-more" : "")}>
      {writeFailure(cause, error, row)}
    </li>
  );
}
