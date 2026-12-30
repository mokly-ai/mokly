import type { ReactNode, Ref, RefObject } from "react";

import type { CommentThread } from "../../data/comments";
import type { Resource } from "../../data/use-resource";

import { commentCopy } from "./copy";
import {
  EmptyList,
  FailedList,
  filtered,
  ThreadFilterControl,
  ThreadList,
  WaitingList,
} from "./list";
import type { RowOpen, ThreadFilter } from "./list";
import type { ThreadPlace } from "./parts";
import { ThreadComments, ThreadHead, ThreadTop } from "./thread";
import type { CommentChanges } from "./thread";

/**
 * The Comments tab's column, in the host slot of the right panel's Comments
 * tab, and in the panel's sheet on a phone: its top, the list's filter or the
 * open thread's line, then its body, which scrolls, and its foot, which holds
 * the composer or the line in its place. Its look is
 * `viewer-canvas-comments-panel.css`, which the viewer's stylesheet imports.
 */
export function CommentsColumn({
  top,
  children,
  foot,
  kind,
  column,
}: {
  top: ReactNode;
  children: ReactNode;
  foot?: ReactNode;
  kind: "list" | "thread";
  column?: Ref<HTMLDivElement>;
}) {
  return (
    <div className="fo-comments-tab" data-kind={kind} ref={column}>
      <div className="fo-comments-top">{top}</div>
      <div className="fo-comments-body">{children}</div>
      {foot != null && <div className="fo-comments-foot">{foot}</div>}
    </div>
  );
}

/** What the open thread shows beside its comments. */
export interface OpenThread {
  thread: CommentThread;
  onBack: () => void;
  /** Resolve or Reopen, where the reader may change the state. */
  lifecycle?: ReactNode;
  /** The note under its heading, such as This view is hidden. */
  note?: ReactNode;
  changes: CommentChanges;
}

export interface CommentsTabProps {
  /** The threads of the shown screen. */
  list: Resource<readonly CommentThread[]>;
  filter: ThreadFilter;
  onFilter: (next: ThreadFilter) => void;
  /** The open thread, which stands in the list's place. */
  open: OpenThread | undefined;
  places: (thread: CommentThread) => ThreadPlace;
  row: RowOpen;
  retry: () => void;
  /** The composer, or the line of a pull request that takes no comments. */
  foot: ReactNode;
  /** The time that the ages count from. */
  now: number;
  /** The tab's column, whose controls take a focus that a press lost. */
  column?: RefObject<HTMLDivElement | null>;
}

/** The words of a choice of the filter that holds no thread. */
function emptyTitle(threads: readonly CommentThread[], filter: ThreadFilter) {
  if (threads.length === 0) return commentCopy.empty;
  return filter === "resolved"
    ? commentCopy.emptyResolved
    : filter === "open"
      ? commentCopy.emptyOpen
      : commentCopy.empty;
}

/** The list of the shown screen in its state: waiting, failed or read. */
function ListBody(props: CommentsTabProps) {
  const { list, filter } = props;
  if (list.status === "loading") return <WaitingList />;
  if (list.status === "error")
    return <FailedList error={list.error} retry={props.retry} />;
  const shown = filtered(list.value, filter);
  if (shown.length === 0)
    return <EmptyList title={emptyTitle(list.value, filter)} />;
  return (
    <ThreadList
      threads={shown}
      places={props.places}
      row={props.row}
      now={props.now}
    />
  );
}

/**
 * The Comments tab: the list of the shown screen's threads, with its filter
 * and the composer of a new thread, or in its place one open thread, with
 * its way back, its comments and the reply composer.
 */
export function CommentsTab(props: CommentsTabProps) {
  const { open, list } = props;
  if (open !== undefined)
    return (
      <CommentsColumn
        kind="thread"
        column={props.column}
        top={
          <ThreadTop
            thread={open.thread}
            onBack={open.onBack}
            lifecycle={open.lifecycle}
          />
        }
        foot={props.foot}
      >
        <ThreadHead
          thread={open.thread}
          place={props.places(open.thread)}
          note={open.note}
        />
        <ThreadComments
          thread={open.thread}
          changes={open.changes}
          now={props.now}
        />
      </CommentsColumn>
    );
  return (
    <CommentsColumn
      kind="list"
      column={props.column}
      top={
        <ThreadFilterControl
          value={props.filter}
          threads={
            list.status === "ready"
              ? list.value
              : list.status === "loading"
                ? "waiting"
                : undefined
          }
          onChange={props.onFilter}
        />
      }
      foot={props.foot}
    >
      <ListBody {...props} />
    </CommentsColumn>
  );
}
