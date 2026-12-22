import { SkeletonCircle } from "@firna/ui/skeleton";

import { MockLink } from "@mokly/mokly";

import { commentCopy, replyCount } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Pending, StateMessage } from "../page-parts";
import { TextBar } from "../placeholders";

import { CommentAvatar, PartLine, Replies } from "./comments-part";
import type { CommentsStage } from "./comments-places";

// status: "ahead" (comments)

/** The list's filter: the open threads, the resolved ones, or all. */
export type ThreadFilter = "open" | "resolved" | "all";

/** How many threads each choice of the filter holds. */
export type FilterCounts = Readonly<Record<ThreadFilter, number>>;

/** The counts of a list whose open and resolved threads the read gave. */
export function filterCounts(open: number, resolved: number): FilterCounts {
  return { open, resolved, all: open + resolved };
}

const choices = [
  { value: "open", label: commentCopy.open },
  { value: "resolved", label: commentCopy.resolved },
  { value: "all", label: commentCopy.all },
] as const;

/**
 * The filter above the list: Open, Resolved and All in one segmented
 * group, each with the count of its threads, Open first. A static drawing
 * draws each choice as a link to the drawing of the list on that choice,
 * as the package's catalogue filter does, and names the shown one as the
 * current page; the app draws a radio group that reads the list again.
 */
export function ThreadFilterControl({
  value,
  counts,
  links = {},
}: {
  value: ThreadFilter;
  /**
   * The count of each choice: `waiting` while the list's read runs, which
   * draws a bar in each count's place, and none after a failed read.
   */
  counts?: FilterCounts | "waiting";
  links?: Partial<Record<ThreadFilter, string>>;
}) {
  return (
    <div
      className="fo-comments-filter"
      role="group"
      aria-label={commentCopy.filter}
    >
      {choices.map((choice) => {
        const current = choice.value === value;
        const content = (
          <>
            {choice.label}
            {counts === "waiting" ? (
              <TextBar className="fo-comments-count" width="0.75em" />
            ) : (
              counts !== undefined && (
                <span className="fo-comments-count">
                  {counts[choice.value]}
                </span>
              )
            )}
          </>
        );
        const to = links[choice.value];
        return to === undefined || current ? (
          <span
            key={choice.value}
            className="fo-comments-choice"
            aria-current={current ? "page" : undefined}
          >
            {content}
          </span>
        ) : (
          <MockLink key={choice.value} className="fo-comments-choice" to={to}>
            {content}
          </MockLink>
        );
      })}
    </div>
  );
}

/**
 * One thread's row: its author's avatar, name and age, its first comment on
 * two lines at most, what it is on with its view or its place, and the faces
 * of the people who replied with the count of the replies. A first comment
 * that was deleted shows Comment deleted, and the row still names the
 * thread's author. The row is one link as a whole, to the drawing of the
 * thread open, where one exists; the app's row opens the thread in the tab.
 */
function ThreadRow({
  thread,
  stage,
  to,
}: {
  thread: DrawnThread;
  stage: CommentsStage;
  to?: string;
}) {
  const [first] = thread.comments;
  const kept = first !== undefined && !("deleted" in first) ? first : undefined;
  const replies = thread.comments.length - 1;
  const content = (
    <>
      <CommentAvatar author={thread.author} />
      <span className="fo-comment-main">
        <span className="fo-comment-by">
          <span className="fo-comment-author">{thread.author.name}</span>
          {kept !== undefined && (
            <time
              className="fo-comment-time"
              dateTime={kept.time.at}
              title={kept.time.whole}
            >
              {kept.time.label}
            </time>
          )}
        </span>
        <span
          className={
            "fo-comment-row-text" +
            (kept === undefined ? " fo-comment-gone" : "")
          }
        >
          {kept === undefined ? commentCopy.deleted : kept.text}
        </span>
        <PartLine thread={thread} stage={stage} />
        {replies > 0 && <Replies thread={thread} count={replyCount(replies)} />}
      </span>
    </>
  );
  return (
    <li className="fo-comment-row-item">
      {to === undefined ? (
        <div className="fo-comment-row">{content}</div>
      ) : (
        <MockLink className="fo-comment-row" to={to}>
          {content}
        </MockLink>
      )}
    </li>
  );
}

/**
 * The threads of the shown screen in one state, newest first, each row
 * leading to the drawing that `links` names for it.
 */
export function ThreadList({
  threads,
  stage,
  links = {},
}: {
  threads: readonly DrawnThread[];
  stage: CommentsStage;
  links?: Readonly<Record<string, string>>;
}) {
  return (
    <ol className="fo-comments-list">
      {threads.map((thread) => {
        const to = links[thread.id];
        return (
          <ThreadRow
            key={thread.id}
            thread={thread}
            stage={stage}
            {...(to === undefined ? {} : { to })}
          />
        );
      })}
    </ol>
  );
}

/**
 * The list while its read runs: one row in the loaded row's own frame, the
 * avatar's circle and a bar for each text that the answer supplies, inside
 * the read's waiting region, which names the read for screen readers.
 */
export function WaitingList() {
  return (
    <Pending label={commentCopy.reading} labelMode="screen-reader-only">
      <ol className="fo-comments-list">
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
      </ol>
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
export function FailedList({ retry }: { retry: string }) {
  return (
    <div className="fo-comments-state">
      <StateMessage
        title={commentCopy.readFailed}
        error
        reference={failureReference}
        action={
          <Action
            instance="comments-read-retry"
            label={commentCopy.retry}
            icon="retry"
            tone="secondary"
            size="sm"
            to={retry}
          />
        }
      />
    </div>
  );
}
