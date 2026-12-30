import { CommentGlyph } from "../../components/comment-icons";
import type { CommentGlyphName } from "../../components/comment-icons";
import type { CommentThread } from "../../data/comments";

import { commentCopy } from "./copy";
import { commentPerson, partAway, partName, viewName } from "./parts";
import type { CommentPerson, ThreadPlace } from "./parts";

/**
 * A person's avatar: a circle in their people colour with their initials.
 * It is a picture beside the name that it shows, so assistive technology
 * skips it.
 */
export function CommentAvatar({
  person,
  size = "comment",
}: {
  person: CommentPerson;
  size?: "comment" | "face";
}) {
  return (
    <span
      className={"fo-canvas-avatar fo-comment-avatar fo-comment-" + size}
      data-person-color={person.color}
      aria-hidden="true"
    >
      {person.initials}
    </span>
  );
}

/** The glyph of a thread's part: its kind, or the absent part's. */
function partGlyph(
  thread: CommentThread,
  place: ThreadPlace,
): CommentGlyphName {
  return partAway(place) ? "away" : thread.anchor.part.kind;
}

/**
 * What follows the part's name: nothing for the screen, that the part is
 * not on this screen, that it may have moved in a row, and otherwise
 * its view, with the hidden mark where the stage hides that view.
 */
function PartWhere({
  thread,
  place,
  row,
}: {
  thread: CommentThread;
  place: ThreadPlace;
  row: boolean;
}) {
  const view = viewName(thread.anchor);
  if (view === undefined) return null;
  if (partAway(place))
    return <span className="fo-comment-view">{commentCopy.away}</span>;
  if (row && place === "guess")
    return (
      <span className="fo-comment-view fo-comment-guess">
        <CommentGlyph name="guess" size={12} />
        {commentCopy.guess}
      </span>
    );
  return (
    <span className="fo-comment-view">
      {place === "hidden" && (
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
 * open thread.
 */
export function PartLine({
  thread,
  place,
  heading = false,
}: {
  thread: CommentThread;
  place: ThreadPlace;
  heading?: boolean;
}) {
  const name = partName(thread.anchor.part);
  const content = (
    <>
      <CommentGlyph name={partGlyph(thread, place)} size={14} />
      <span className="fo-comment-part-name" title={name}>
        {name}
      </span>
      <PartWhere thread={thread} place={place} row={!heading} />
    </>
  );
  return heading ? (
    <h2 className="fo-comment-part fo-comment-part-heading">{content}</h2>
  ) : (
    <span className="fo-comment-part">{content}</span>
  );
}

/** The faces of the people who replied, each once, and the reply count. */
export function Replies({
  thread,
  count,
}: {
  thread: CommentThread;
  count: string;
}) {
  const seen = new Map<string, CommentPerson>();
  for (const comment of thread.comments.slice(1))
    if (!comment.deleted && comment.authorId !== null)
      seen.set(
        comment.authorId,
        commentPerson(comment.authorId, comment.authorName),
      );
  return (
    <span className="fo-comment-replies">
      <span className="fo-comment-faces">
        {[...seen].map(([id, person]) => (
          <CommentAvatar key={id} person={person} size="face" />
        ))}
      </span>
      {count}
    </span>
  );
}
