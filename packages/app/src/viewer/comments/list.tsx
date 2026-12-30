import { SkeletonCircle } from "@firna/ui/skeleton";
import type { MouseEvent } from "react";

import { PlainList } from "@mokly/ui/plain-list";

import type { ApiError } from "../../api/errors";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { Pending, StateMessage } from "../../components/page-parts";
import { TextBar } from "../../components/placeholders";
import type { CommentThread } from "../../data/comments";

import { commentCopy, replyCount } from "./copy";
import { CommentAvatar, PartLine, Replies } from "./part-line";
import { commentPerson } from "./parts";
import type { ThreadPlace } from "./parts";
import { commentTime } from "./time";

/** The list's filter: the open threads, the resolved ones, or all. */
export type ThreadFilter = "open" | "resolved" | "all";

const choices = [
  { value: "open", label: commentCopy.open },
  { value: "resolved", label: commentCopy.resolved },
  { value: "all", label: commentCopy.all },
] as const;

/** The threads of one choice of the filter, in the order of the read. */
export function filtered(
  threads: readonly CommentThread[],
  filter: ThreadFilter,
): readonly CommentThread[] {
  return filter === "all"
    ? threads
    : threads.filter((thread) => thread.state === filter);
}

/**
 * The filter above the list: Open, Resolved and All in one group of buttons,
 * where the chosen one is the current item, each with the count of its
 * threads of the shown screen, Open first. While
 * the read runs, a bar stands in each count's place, and a failed read
 * draws no count.
 */
export function ThreadFilterControl({
  value,
  threads,
  onChange,
}: {
  value: ThreadFilter;
  threads: readonly CommentThread[] | "waiting" | undefined;
  onChange: (next: ThreadFilter) => void;
}) {
  return (
    <div
      className="fo-comments-filter"
      role="group"
      aria-label={commentCopy.filter}
    >
      {choices.map((choice) => {
        const current = choice.value === value;
        return (
          <button
            key={choice.value}
            type="button"
            aria-current={current ? "true" : undefined}
            className="fo-comments-choice"
            onClick={() => onChange(choice.value)}
          >
            {choice.label}
            {threads === "waiting" ? (
              <TextBar className="fo-comments-count" width="0.75em" />
            ) : (
              threads !== undefined && (
                <span className="fo-comments-count">
                  {filtered(threads, choice.value).length}
                </span>
              )
            )}
          </button>
        );
      })}
    </div>
  );
}

/** How a row opens its thread: the address it names, and the press. */
export interface RowOpen {
  href: (threadId: string) => string;
  open: (threadId: string) => void;
}

/**
 * One thread's row: its author's avatar, name and age, its first comment on
 * two lines at most, what it is on with its view or its place, and the faces
 * of the people who replied with the count of the replies. The row is one
 * link, which opens the thread in the tab.
 */
function ThreadRow({
  thread,
  place,
  row,
  now,
}: {
  thread: CommentThread;
  place: ThreadPlace;
  row: RowOpen;
  now: number;
}) {
  const [first] = thread.comments;
  const kept = first.deleted ? undefined : first;
  const time =
    kept === undefined ? undefined : commentTime(kept.createdAt, now);
  const replies = thread.comments.length - 1;
  const person = commentPerson(thread.authorId, thread.authorName);
  const press = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    row.open(thread.id);
  };
  return (
    <li className="fo-comment-row-item">
      <a
        className="fo-comment-row"
        data-thread={thread.id}
        href={row.href(thread.id)}
        onClick={press}
      >
        <CommentAvatar person={person} />
        <span className="fo-comment-main">
          <span className="fo-comment-by">
            <span className="fo-comment-author">{person.name}</span>
            {time !== undefined && (
              <time
                className="fo-comment-time"
                dateTime={time.at}
                title={time.whole}
              >
                {time.label}
              </time>
            )}
          </span>
          <span
            className={
              "fo-comment-row-text" +
              (kept === undefined ? " fo-comment-gone" : "")
            }
          >
            {kept === undefined ? commentCopy.deleted : kept.body}
          </span>
          <PartLine thread={thread} place={place} />
          {replies > 0 && (
            <Replies thread={thread} count={replyCount(replies)} />
          )}
        </span>
      </a>
    </li>
  );
}

/** The threads of the shown screen in one state, newest first. */
export function ThreadList({
  threads,
  places,
  row,
  now,
}: {
  threads: readonly CommentThread[];
  places: (thread: CommentThread) => ThreadPlace;
  row: RowOpen;
  now: number;
}) {
  return (
    <PlainList as="ol" className="fo-comments-list">
      {threads.map((thread) => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          place={places(thread)}
          row={row}
          now={now}
        />
      ))}
    </PlainList>
  );
}

/**
 * The list while its read runs: one row in the loaded row's own frame,
 * inside the read's waiting region, which names the read for screen
 * readers.
 */
export function WaitingList() {
  return (
    <Pending label={commentCopy.reading} labelMode="screen-reader-only">
      <PlainList as="ol" className="fo-comments-list">
        <li className="fo-comment-row-item">
          <div className="fo-comment-row">
            <span className="fo-comment-avatar-wait" aria-hidden="true">
              <SkeletonCircle diameter={24} />
            </span>
            <span className="fo-comment-main">
              <span className="fo-comment-by">
                <TextBar className="fo-comment-author" width="6em" />
              </span>
              <TextBar className="fo-comment-row-text" width="14em" />
              <TextBar className="fo-comment-part" width="9em" />
            </span>
          </div>
        </li>
      </PlainList>
    </Pending>
  );
}

/** The list of a choice with no thread: what is absent, as one line. */
export function EmptyList({ title }: { title: string }) {
  return (
    <div className="fo-comments-state">
      <StateMessage title={title} />
    </div>
  );
}

/**
 * The list's failed read: the cause, announced as an alert, Try again,
 * which reads the list again, and Details with Mokly's reference.
 */
export function FailedList({
  error,
  retry,
}: {
  error: ApiError;
  retry: () => void;
}) {
  return (
    <div className="fo-comments-state">
      <StateMessage
        title={commentCopy.readFailed}
        error
        action={
          <Action
            label={commentCopy.retry}
            icon="retry"
            tone="secondary"
            size="sm"
            onPress={retry}
          />
        }
        details={<ErrorDetails reference={error.requestId} />}
      />
    </div>
  );
}
