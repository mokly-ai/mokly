import { commentPeople, commentTimes, headingThread } from "./comments";
import type { DrawnThread, ThreadPart } from "./comments";

/**
 * The threads of Home whose parts this publication does not have where they
 * started, and the part that Cal picks for a new thread. `comments.ts` holds
 * the threads that this publication places exactly.
 */

/** Alex's heading thread, which this publication places by a guess. */
export const guessedThread: DrawnThread = {
  ...headingThread,
  id: "heading-guess",
  place: "guess",
};

/**
 * Sam's thread on the footer's links, which this publication no longer has,
 * from a publication that has expired since.
 */
export const footerThread: DrawnThread = {
  id: "footer",
  part: {
    kind: "instance",
    name: "Footer · links",
    frame: "desktop-light",
    sample: "card",
  },
  place: "expired",
  resolved: false,
  comments: [
    {
      author: commentPeople.sam,
      time: commentTimes.threeDays,
      text: "Do we still need the second column of links?",
    },
  ],
};

/**
 * The part that Cal picked for a new thread: the heading of the first card
 * in the desktop view, which lies in the card's component instance. The
 * composer offers the screen, the instance and the element, with the
 * instance chosen.
 */
export const pickedPart = {
  instance: {
    kind: "instance",
    name: "Card · feature",
    frame: "desktop-light",
    sample: "card",
  },
  element: {
    kind: "element",
    name: "Heading",
    frame: "desktop-light",
    sample: "card",
  },
} as const satisfies Record<string, ThreadPart>;

/** The text of Cal's new thread, which the composer keeps while it posts. */
export const draftText = "Could the cards share one height?";
