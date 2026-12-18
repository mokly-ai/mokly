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

import { frameByKey, partBox } from "./comments-places";

// status: "ahead" (comments)

/** What a thread is on, as its row, its head and its pin name it. */
export function partName(part: ThreadPart): string {
  return part.kind === "screen" ? commentCopy.screen : part.name;
}

/** Who started a thread: the author of its first comment that is kept. */
export function starter(thread: DrawnThread): CommentAuthor | undefined {
  for (const comment of thread.comments)
    if (!("deleted" in comment)) return comment.author;
  return undefined;
}

/**
 * A pin's name: who started the thread and what it is on, and, for a
 * guessed place, that the part may have moved.
 */
export function pinName(thread: DrawnThread): string {
  const words = [starter(thread)?.name ?? "", partName(thread.part)];
  if (thread.place === "guess") words.push(commentCopy.guess.toLowerCase());
  return words.filter((word) => word !== "").join(", ");
}

/**
 * One pin over its part: the registered Button through `Action`, which
 * opens the thread, with the starter's initials laid over it in a bubble
 * whose point marks the part's top end corner. The open thread's pin is
 * pressed and draws an outline round its part. A guessed place adds the
 * question mark at the bubble's corner. The bubble, the outline and the
 * mark are pictures; the Button's name says what they show.
 */
function Pin({ thread, selected }: { thread: DrawnThread; selected: boolean }) {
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
          pressed={selected}
        />
        <span className="fo-comment-pin-face" aria-hidden="true">
          {starter(thread)?.initials}
        </span>
        {thread.place === "guess" && (
          <span className="fo-comment-pin-guess" aria-hidden="true">
            <CommentGlyph name="guess" size={12} />
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * The draft's pin while the reader writes a new thread on a picked part:
 * the reader's initials in the selected bubble, with the outline round the
 * part. It is a picture, because the composer names the part.
 */
function DraftPin({ initials }: { initials: string }) {
  return (
    <span className="fo-comment-mark" data-selected="" aria-hidden="true">
      <span className="fo-comment-mark-outline" />
      <span className="fo-comment-pin">
        <span className="fo-comment-pin-face">{initials}</span>
      </span>
    </span>
  );
}

/**
 * The markers of the shown threads at a view: one pin for each thread on a
 * part that the shown publication places exactly or by a guess. A screen
 * thread has no pin, and a thread whose part is not in this publication
 * stays in the list alone. `selected` names the open thread.
 */
export function threadMarkers(
  threads: readonly DrawnThread[],
  view: CanvasView,
  selected?: string,
): MarkerRecord[] {
  return threads.flatMap((thread) => {
    const { part, place } = thread;
    if (part.kind === "screen" || (place !== "exact" && place !== "guess"))
      return [];
    return [
      {
        id: "comment-" + thread.id,
        rect: partBox(view, frameByKey(part.frame), part.sample),
        content: <Pin thread={thread} selected={thread.id === selected} />,
      },
    ];
  });
}

/** The draft's marker over the picked part of a thread that starts. */
export function draftMarker(
  part: ThreadPart,
  view: CanvasView,
  initials: string,
): MarkerRecord[] {
  if (part.kind === "screen") return [];
  return [
    {
      id: "comment-draft",
      rect: partBox(view, frameByKey(part.frame), part.sample),
      content: <DraftPin initials={initials} />,
    },
  ];
}
