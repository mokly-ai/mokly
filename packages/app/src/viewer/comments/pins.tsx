import type { CSSProperties } from "react";

import type { ElementRef, InstanceRef, ViewerMarker } from "@mokly/viewer";

import { Action } from "../../components/action";
import { CommentGlyph } from "../../components/comment-icons";
import type { CommentThread, CommentThreadAnchor } from "../../data/comments";

import { filtered } from "./list";
import type { ThreadFilter } from "./list";
import { commentPerson, pinName } from "./parts";
import type { CommentPerson, ThreadPlace } from "./parts";

/** The ID of the draft's marker, which no thread ID can take. */
export const draftMarkerId = "draft";

/** Where a pin stands when `before` other pins of its part come first. */
function pinShift(before: number): CSSProperties | undefined {
  return before === 0
    ? undefined
    : { transform: `translateX(${-100 * before}%)` };
}

/** The bubble with a person's initials, in their colour. */
function PinFace({ person }: { person: CommentPerson }) {
  return (
    <span
      className="fo-comment-pin-face"
      data-person-color={person.color}
      aria-hidden="true"
    >
      {person.initials}
    </span>
  );
}

/**
 * One pin over its part: a Button, which opens the thread, with the author's
 * initials laid over it in a bubble of the author's colour, whose point marks
 * the part's top end corner. The open thread's pin is pressed and draws an
 * outline round its part. A guessed place adds the warning mark at the
 * bubble's corner. The bubble, the outline and the mark are pictures; the
 * Button's name says what they show. The pins of one part stand side by side:
 * `before` counts the pins between this one and the part's corner.
 */
function Pin({
  thread,
  place,
  selected,
  before,
  onOpen,
}: {
  thread: CommentThread;
  place: ThreadPlace;
  selected: boolean;
  before: number;
  onOpen: () => void;
}) {
  const name = pinName(thread, place);
  return (
    <span
      className="fo-comment-mark"
      data-thread={thread.id}
      data-selected={selected ? "" : undefined}
      data-guess={place === "guess" ? "" : undefined}
    >
      {selected && (
        <span className="fo-comment-mark-outline" aria-hidden="true" />
      )}
      <span className="fo-comment-pin" style={pinShift(before)} title={name}>
        <Action
          label={name}
          tone="quiet"
          size="sm"
          block
          singleLine
          pressed={selected}
          onPress={onOpen}
        />
        <PinFace person={commentPerson(thread.authorId, thread.authorName)} />
        {place === "guess" && (
          <span className="fo-comment-pin-guess" aria-hidden="true">
            <CommentGlyph name="guess" size={10} />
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
function DraftPin({
  person,
  before,
}: {
  person: CommentPerson;
  before: number;
}) {
  return (
    <span className="fo-comment-mark" data-selected="" aria-hidden="true">
      <span className="fo-comment-mark-outline" />
      <span className="fo-comment-pin" style={pinShift(before)}>
        <PinFace person={person} />
      </span>
    </span>
  );
}

/** The scope of an anchor: its screen, step, viewport and scheme. */
function scope(anchor: CommentThreadAnchor): Omit<InstanceRef, "key"> {
  return {
    screenPath: anchor.screenPath,
    ...(anchor.stepIndex === undefined ? {} : { stepIndex: anchor.stepIndex }),
    viewport: anchor.viewport,
    colorScheme: anchor.colorScheme,
  };
}

/** The target of a marker on an anchor's part, or nothing for the screen. */
export function anchorTarget(
  anchor: CommentThreadAnchor,
): { instance: InstanceRef } | { element: ElementRef } | undefined {
  const { part } = anchor;
  if (part.kind === "screen") return undefined;
  if (part.kind === "instance")
    return { instance: { ...scope(anchor), key: part.key } };
  return {
    element: {
      ...scope(anchor),
      owner: part.owner,
      path: part.path,
      tag: part.tag,
      id: part.id,
      className: part.className,
      text: part.text,
    },
  };
}

/**
 * The markers of the threads that the list's filter shows, and of the open
 * thread: one pin for each thread on a part, and the draft's pin over a
 * picked part. The viewer shows each pin where it
 * places its part, and reports each marker's state.
 */
export function commentMarkers(input: {
  threads: readonly CommentThread[];
  filter: ThreadFilter;
  places: (thread: CommentThread) => ThreadPlace;
  selected: string | undefined;
  onOpen: (threadId: string) => void;
  draft: { anchor: CommentThreadAnchor; reader: CommentPerson } | undefined;
}): ViewerMarker[] {
  const pins = new Map<string, number>();
  /** The count of the pins that already stand on the target's part. */
  const taken = (target: object) => {
    const part = JSON.stringify(target);
    const before = pins.get(part) ?? 0;
    pins.set(part, before + 1);
    return before;
  };
  const listed = new Set(filtered(input.threads, input.filter));
  const pinned = input.threads.filter(
    (thread) => listed.has(thread) || thread.id === input.selected,
  );
  const markers = pinned.flatMap((thread): ViewerMarker[] => {
    const target = anchorTarget(thread.anchor);
    if (target === undefined) return [];
    const content = (
      <Pin
        thread={thread}
        place={input.places(thread)}
        selected={thread.id === input.selected}
        before={taken(target)}
        onOpen={() => input.onOpen(thread.id)}
      />
    );
    return [{ id: thread.id, ...target, content }];
  });
  const { draft } = input;
  const target = draft === undefined ? undefined : anchorTarget(draft.anchor);
  if (draft === undefined || target === undefined) return markers;
  const content = <DraftPin person={draft.reader} before={taken(target)} />;
  return [...markers, { id: draftMarkerId, ...target, content }];
}
