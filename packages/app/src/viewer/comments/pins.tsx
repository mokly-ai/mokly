import type { ElementRef, InstanceRef, ViewerMarker } from "@mokly/viewer";

import { Action } from "../../components/action";
import { CommentGlyph } from "../../components/comment-icons";
import type { Thread, ThreadAnchor } from "../../data/comments";

import { commentPerson, pinName } from "./parts";
import type { CommentPerson, ThreadPlace } from "./parts";

/** The ID of the draft's marker, which no thread ID can take. */
export const draftMarkerId = "draft";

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
 * Button's name says what they show.
 */
function Pin({
  thread,
  place,
  selected,
  onOpen,
}: {
  thread: Thread;
  place: ThreadPlace;
  selected: boolean;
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
      <span className="fo-comment-pin" title={name}>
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
function DraftPin({ person }: { person: CommentPerson }) {
  return (
    <span className="fo-comment-mark" data-selected="" aria-hidden="true">
      <span className="fo-comment-mark-outline" />
      <span className="fo-comment-pin">
        <PinFace person={person} />
      </span>
    </span>
  );
}

/** The scope of an anchor: its screen, step, viewport and scheme. */
function scope(anchor: ThreadAnchor): Omit<InstanceRef, "key"> {
  return {
    screenPath: anchor.screenPath,
    ...(anchor.stepIndex === undefined ? {} : { stepIndex: anchor.stepIndex }),
    viewport: anchor.viewport,
    colorScheme: anchor.colorScheme,
  };
}

/** The target of a marker on an anchor's part, or nothing for the screen. */
export function anchorTarget(
  anchor: ThreadAnchor,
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
 * The markers of the shown threads: one pin for each thread on a part, and
 * the draft's pin over a picked part. The viewer shows each pin where it
 * places its part, and reports each marker's state.
 */
export function commentMarkers(input: {
  threads: readonly Thread[];
  places: (thread: Thread) => ThreadPlace;
  selected: string | undefined;
  onOpen: (threadId: string) => void;
  draft: { anchor: ThreadAnchor; reader: CommentPerson } | undefined;
}): ViewerMarker[] {
  const markers = input.threads.flatMap((thread): ViewerMarker[] => {
    const target = anchorTarget(thread.anchor);
    if (target === undefined) return [];
    const content = (
      <Pin
        thread={thread}
        place={input.places(thread)}
        selected={thread.id === input.selected}
        onOpen={() => input.onOpen(thread.id)}
      />
    );
    return [{ id: thread.id, ...target, content }];
  });
  const { draft } = input;
  const target = draft === undefined ? undefined : anchorTarget(draft.anchor);
  if (draft === undefined || target === undefined) return markers;
  const content = <DraftPin person={draft.reader} />;
  return [...markers, { id: draftMarkerId, ...target, content }];
}
