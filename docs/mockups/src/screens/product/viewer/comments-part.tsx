import { commentCopy } from "../../../fixtures/comment-copy";
import type { CommentAuthor, DrawnThread } from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import type { CommentGlyphName } from "../comment-icons";

import { viewShown } from "./comments-places";
import type { CommentsStage } from "./comments-places";
import { partName } from "./comments-pins";
import { screenFrames } from "./published-frames";

// status: "ahead" (comments)

/**
 * The parts that a row of the list and an open thread's heading share: a
 * person's avatar in their colour, and the line that names what a thread is
 * on, with the glyph of its kind, its view, and the words of its place.
 */

/** The sizes of a comment's avatar: beside a comment, or a face of a reply. */
export type AvatarSize = "comment" | "face";

/**
 * A person's avatar: a circle in their people colour with their initials.
 * It is a picture beside the name that it shows, so assistive technology
 * skips it.
 */
export function CommentAvatar({
  author,
  size = "comment",
}: {
  author: CommentAuthor;
  size?: AvatarSize;
}) {
  return (
    <span
      className={"fo-canvas-avatar fo-comment-avatar fo-comment-" + size}
      data-person-color={author.color}
      aria-hidden="true"
    >
      {author.initials}
    </span>
  );
}

/** The name of the view where a part's thread started, such as Mobile · Light. */
export function viewName(thread: DrawnThread): string | undefined {
  const { part } = thread;
  if (part.kind === "screen") return undefined;
  return screenFrames.find((frame) => frame.key === part.frame)?.label;
}

/** Whether the shown publication does not have the thread's part. */
export function partAway(thread: DrawnThread): boolean {
  return thread.place === "away" || thread.place === "expired";
}

/** The glyph of a thread's part: its kind, or the absent part's. */
function partGlyph(thread: DrawnThread): CommentGlyphName {
  return partAway(thread) ? "away" : thread.part.kind;
}

/**
 * What follows the part's name: nothing for the screen, that the part is
 * not in this publication, that it may have moved in a row, and otherwise
 * its view, with the hidden mark where the stage hides that view.
 */
function PartWhere({
  thread,
  stage,
  row,
}: {
  thread: DrawnThread;
  stage: CommentsStage;
  row: boolean;
}) {
  const view = viewName(thread);
  if (view === undefined) return null;
  if (partAway(thread))
    return <span className="fo-comment-view">{commentCopy.away}</span>;
  if (row && thread.place === "guess")
    return (
      <span className="fo-comment-view fo-comment-guess">
        <CommentGlyph name="guess" size={12} />
        {commentCopy.guess}
      </span>
    );
  const hidden = !viewShown(stage, thread.part);
  return (
    <span className="fo-comment-view">
      {hidden && (
        <span
          className="fo-comment-hidden"
          role="img"
          aria-label={commentCopy.hiddenMark}
          title={commentCopy.hiddenMark}
        >
          <CommentGlyph name="hidden" size={13} />
        </span>
      )}
      {view}
    </span>
  );
}

/**
 * The line that names what a thread is on: the glyph of its kind, its name,
 * and its view or its place, in a row of the list, or as the heading of an
 * open thread, where the part's name takes the ink of a heading.
 */
export function PartLine({
  thread,
  stage,
  heading = false,
}: {
  thread: DrawnThread;
  stage: CommentsStage;
  heading?: boolean;
}) {
  const content = (
    <>
      <CommentGlyph name={partGlyph(thread)} size={14} />
      <span className="fo-comment-part-name">{partName(thread.part)}</span>
      <PartWhere thread={thread} stage={stage} row={!heading} />
    </>
  );
  return heading ? (
    <h2 className="fo-comment-part fo-comment-part-heading">{content}</h2>
  ) : (
    <span className="fo-comment-part">{content}</span>
  );
}

/** The people who replied to a thread, each once, in the order they replied. */
function repliers(thread: DrawnThread): CommentAuthor[] {
  const seen = new Map<string, CommentAuthor>();
  for (const comment of thread.comments.slice(1))
    if (!("deleted" in comment)) seen.set(comment.author.name, comment.author);
  return [...seen.values()];
}

/** The faces of the people who replied, and the count of the replies. */
export function Replies({
  thread,
  count,
}: {
  thread: DrawnThread;
  count: string;
}) {
  return (
    <span className="fo-comment-replies">
      <span className="fo-comment-faces">
        {repliers(thread).map((author) => (
          <CommentAvatar key={author.name} author={author} size="face" />
        ))}
      </span>
      {count}
    </span>
  );
}
