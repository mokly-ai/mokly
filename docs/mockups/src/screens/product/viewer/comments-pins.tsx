import type { CanvasView } from "@mokly/ui/canvas-stage";
import type { MarkerRecord } from "@mokly/ui/embedded-layout";

import { commentCopy } from "../../../fixtures/comment-copy";
import type {
  CommentAuthor,
  DrawnThread,
  ThreadPart,
} from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { partBox, viewShown } from "./comments-places";
import type { CommentsStage } from "./comments-places";

// status: "ahead" (comments)

/** What a thread is on, as its row, its head and its pin name it. */
export function partName(part: ThreadPart): string {
  return part.kind === "screen" ? commentCopy.wholeScreen : part.name;
}

/**
 * A pin's name: the thread's author and what it is on, and, for a guessed
 * place, that the part may have moved.
 */
export function pinName(thread: DrawnThread): string {
  const words = [thread.author.name, partName(thread.part)];
  if (thread.place === "guess") words.push(commentCopy.guess.toLowerCase());
  return words.join(", ");
}

/**
 * One pin over its part: the registered Button through `Action`, which
 * opens the thread, with the author's initials laid over it in a bubble of
 * the author's colour, whose point marks the part's top end corner. A pin
 * with a drawing to open is a link; the others are toggles, and the open
 * thread's pin is pressed and draws an outline round its part. A guessed
 * place adds the warning mark at the bubble's corner. The bubble, the
 * outline and the mark are pictures; the Button's name says what they show.
 */
function Pin({
  thread,
  selected,
  to,
}: {
  thread: DrawnThread;
  selected: boolean;
  to?: string;
}) {
  return (
    <span
      className="fo-comment-mark"
      data-selected={selected ? "" : undefined}
      data-guess={thread.place === "guess" ? "" : undefined}
    >
      {selected && (
        <span className="fo-comment-mark-outline" aria-hidden="true" />
      )}
      <span className="fo-comment-pin" title={pinName(thread)}>
        <Action
          instance={"comment-pin-" + thread.id}
          label={pinName(thread)}
          tone="quiet"
          size="sm"
          block
          singleLine
          {...(to === undefined ? { pressed: selected } : { to })}
        />
        <PinFace author={thread.author} />
        {thread.place === "guess" && (
          <span className="fo-comment-pin-guess" aria-hidden="true">
            <CommentGlyph name="guess" size={10} />
          </span>
        )}
      </span>
    </span>
  );
}

/** The bubble with a person's initials, in their colour. */
function PinFace({ author }: { author: CommentAuthor }) {
  return (
    <span
      className="fo-comment-pin-face"
      data-person-color={author.color}
      aria-hidden="true"
    >
      {author.initials}
    </span>
  );
}

/**
 * The draft's pin while the reader writes a new thread on a picked part:
 * the reader's initials in the selected bubble, with the outline round the
 * part. It is a picture, because the composer names the part.
 */
function DraftPin({ author }: { author: CommentAuthor }) {
  return (
    <span className="fo-comment-mark" data-selected="" aria-hidden="true">
      <span className="fo-comment-mark-outline" />
      <span className="fo-comment-pin">
        <PinFace author={author} />
      </span>
    </span>
  );
}

/**
 * Whether a thread has a pin on the stage: a thread on a part that the shown
 * publication places exactly or by a guess, in a view that the stage shows.
 * A thread on the screen, a part that is not in this publication and a
 * view that the stage hides have none.
 */
export function pinned(stage: CommentsStage, thread: DrawnThread): boolean {
  const { part, place } = thread;
  return (
    part.kind !== "screen" &&
    (place === "exact" || place === "guess") &&
    viewShown(stage, part)
  );
}

/**
 * The markers of the shown threads at a view: one pin for each pinned
 * thread. `selected` names the open thread, and `links` the drawing that
 * each pin opens.
 */
export function threadMarkers(
  stage: CommentsStage,
  threads: readonly DrawnThread[],
  view: CanvasView,
  selected?: string,
  links: Readonly<Record<string, string>> = {},
): MarkerRecord[] {
  return threads.flatMap((thread) => {
    const { part } = thread;
    if (part.kind === "screen" || !pinned(stage, thread)) return [];
    const to = thread.id === selected ? undefined : links[thread.id];
    return [
      {
        id: "comment-" + thread.id,
        rect: partBox(stage, view, part.frame, part.sample),
        content: (
          <Pin
            thread={thread}
            selected={thread.id === selected}
            {...(to === undefined ? {} : { to })}
          />
        ),
      },
    ];
  });
}

/** The draft's marker over the picked part of a thread that starts. */
export function draftMarker(
  stage: CommentsStage,
  part: ThreadPart,
  view: CanvasView,
  author: CommentAuthor,
): MarkerRecord[] {
  if (part.kind === "screen") return [];
  return [
    {
      id: "comment-draft",
      rect: partBox(stage, view, part.frame, part.sample),
      content: <DraftPin author={author} />,
    },
  ];
}
