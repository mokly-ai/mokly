import { SkeletonCircle } from "@firna/ui/skeleton";
import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import { Avatar } from "../../../entries/design/avatar.mockup";
import { Segmented } from "../../../entries/design/segmented.mockup";
import { commentCopy, replyCount } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";
import { failureReference } from "../../../fixtures/product-states";
import { CommentGlyph } from "../comment-icons";
import { Action, Pending, StateMessage } from "../page-parts";
import { TextBar } from "../placeholders";

import { partName, starter } from "./comments-pins";

/** The list's filter: the open threads, or the resolved ones. */
export type ThreadFilter = "open" | "resolved";

/**
 * The filter above the list, the registered Segmented, which reads the
 * list again for the threads in that state.
 */
export function ThreadFilterControl({ value }: { value: ThreadFilter }) {
  return (
    <div className="fo-comments-filter">
      <Segmented
        moklyInstance="comments-filter"
        label={commentCopy.filter}
        value={value}
        options={[
          { label: commentCopy.open, value: "open" },
          { label: commentCopy.resolved, value: "resolved" },
        ]}
      />
    </div>
  );
}

/**
 * What a row says of the thread's place in the shown publication: nothing
 * for an exact place, that the part may have moved for a guess, and that
 * the part is not in this publication otherwise.
 */
function PlaceNote({ thread }: { thread: DrawnThread }) {
  if (thread.place === "exact") return null;
  const guess = thread.place === "guess";
  return (
    <span className={"fo-comment-place" + (guess ? " fo-comment-guess" : "")}>
      {guess && <CommentGlyph name="guess" size={12} />}
      {guess ? commentCopy.guess : commentCopy.away}
    </span>
  );
}

/**
 * One thread's row: its starter's avatar, name and age, what it is on and
 * where this publication has it, its first comment on two lines at most,
 * and its replies. The row is one link as a whole, to the drawing of the
 * thread open, where one exists; the app's row opens the thread in the
 * panel.
 */
function ThreadRow({ thread, to }: { thread: DrawnThread; to?: string }) {
  const author = starter(thread);
  const [first] = thread.comments;
  const firstKept = thread.comments.find((comment) => !("deleted" in comment));
  const content = (
    <>
      <span className="fo-comment-row-head">
        <Avatar
          moklyInstance={"comment-row-" + thread.id}
          label={author?.initials ?? ""}
          tone="soft"
          size={20}
          decorative
        />
        <span className="fo-comment-row-author">{author?.name}</span>
        {firstKept !== undefined && !("deleted" in firstKept) && (
          <time
            className="fo-comment-row-time"
            dateTime={firstKept.time.at}
            title={firstKept.time.whole}
          >
            {firstKept.time.label}
          </time>
        )}
      </span>
      <span className="fo-comment-row-part">
        <CommentGlyph name={thread.part.kind} size={14} />
        <span>{partName(thread.part)}</span>
        <PlaceNote thread={thread} />
      </span>
      <span className="fo-comment-row-text">
        {first === undefined || "deleted" in first
          ? commentCopy.deleted
          : first.text}
      </span>
      {thread.comments.length > 1 && (
        <span className="fo-comment-row-replies">
          {replyCount(thread.comments.length - 1)}
        </span>
      )}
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
 * The threads of the shown screen in one state, each row leading to the
 * drawing that `links` names for it.
 */
export function ThreadList({
  threads,
  links = {},
}: {
  threads: readonly DrawnThread[];
  links?: Readonly<Record<string, string>>;
}) {
  return (
    <ol className="fo-comments-list">
      {threads.map((thread) => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          {...(links[thread.id] === undefined ? {} : { to: links[thread.id] })}
        />
      ))}
    </ol>
  );
}

/**
 * One row while the list's read runs, in the loaded row's own frame: the
 * avatar's circle and a bar for each text the answer supplies.
 */
function WaitingRow() {
  return (
    <li className="fo-comment-row-item">
      <div className="fo-comment-row">
        <span className="fo-comment-row-head">
          <span aria-hidden="true">
            <SkeletonCircle diameter={20} />
          </span>
          <TextBar className="fo-comment-row-author" width="6em" />
        </span>
        <TextBar className="fo-comment-row-part" width="8em" />
        <TextBar className="fo-comment-row-text" width="14em" />
      </div>
    </li>
  );
}

/** The list while its read runs: three rows in their placeholder form. */
export function WaitingList() {
  return (
    <Pending label={commentCopy.reading} labelMode="screen-reader-only">
      <ol className="fo-comments-list">
        <WaitingRow />
        <WaitingRow />
        <WaitingRow />
      </ol>
    </Pending>
  );
}

/** The list of a state with no thread: what is absent, as one line. */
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

/** The list's body: the filter above what the list shows. */
export function ListBody({
  filter,
  children,
}: {
  filter: ThreadFilter;
  children: ReactNode;
}) {
  return (
    <>
      <ThreadFilterControl value={filter} />
      {children}
    </>
  );
}
