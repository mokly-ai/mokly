import { olderCommit } from "./commit-history";
import type { PersonColor } from "./presence";
import { members } from "./product";
import { publication } from "./publications";
import { currentScreen } from "./viewer-catalogue";

/**
 * The screen comments of Home, the screen that the ready viewer drawings
 * show, on Cal's branch. Cal is the reader: an owner, so he can start
 * threads, reply, edit his own comments, delete any comment, and resolve and
 * reopen every thread. The people are members of the workspace. Each comment
 * shows its author's display name, and each person keeps the colour that the
 * viewer's presence draws them in.
 */

/** One author of a comment, in their people colour. */
export interface CommentAuthor {
  name: string;
  initials: string;
  color: PersonColor;
}

const [cal, alex, sam] = members;

/** The people who write the drawn comments. */
export const commentPeople = {
  cal: { name: cal.name, initials: cal.initials, color: "pink" },
  alex: { name: alex.name, initials: alex.initials, color: "violet" },
  sam: { name: sam.name, initials: sam.initials, color: "orange" },
  maya: { name: "Maya Chen", initials: "MC", color: "blue" },
} as const satisfies Record<string, CommentAuthor>;

/**
 * When a comment was written: the short age that the thread shows, and the
 * whole time, which its tooltip and its `time` element give.
 */
export interface CommentTime {
  label: string;
  whole: string;
  at: string;
}

/** One comment, or the place of a deleted comment that has replies. */
export type DrawnComment =
  | { author: CommentAuthor; time: CommentTime; text: string }
  | { deleted: true };

/**
 * A part of the sample screen that a pin can stand on: its heading, its
 * hero action or its first card.
 */
export type SamplePart = "title" | "action" | "card";

/**
 * What a thread is on: the whole screen, or a part of one view of it, a
 * component instance or any other element, named as the viewer names it.
 * `frame` names the view where the thread started by its frame on the
 * canvas, such as `mobile-light`.
 */
export type ThreadPart =
  | { kind: "screen" }
  | {
      kind: "instance" | "element";
      name: string;
      frame: string;
      sample: SamplePart;
    };

/**
 * Where the shown publication has the thread's part: `exact` shows its pin,
 * `guess` shows its pin with the mark that the part may have moved, and
 * `away` leaves the thread out of the canvas, with View original.
 */
export type ThreadPlace = "exact" | "guess" | "away";

/**
 * One thread of the shown screen. `author` started it, and stays its
 * author after the first comment is deleted.
 */
/**
 * Where a thread started: its reference, the commit, the screen and the view
 * of its part, which View original opens.
 */
export interface ThreadOrigin {
  reference: string;
  commit: string;
  screen: string;
  view: string;
}

export interface DrawnThread {
  id: string;
  author: CommentAuthor;
  part: ThreadPart;
  place: ThreadPlace;
  resolved: boolean;
  comments: readonly DrawnComment[];
  /** Where a thread whose part is away started. */
  origin?: ThreadOrigin;
}

/** One time of the drawn comments, on 18 December 2026, in UTC. */
function at(label: string, whole: string, iso: string): CommentTime {
  return { label, whole, at: iso };
}

/** The times of the drawn comments, newest last. */
export const commentTimes = {
  threeDays: at("3d", "15 Dec 2026, 16:05 UTC", "2026-12-15T16:05:00Z"),
  twoDays: at("2d", "16 Dec 2026, 09:40 UTC", "2026-12-16T09:40:00Z"),
  yesterday: at("1d", "17 Dec 2026, 11:12 UTC", "2026-12-17T11:12:00Z"),
  threeHours: at("3h", "18 Dec 2026, 09:02 UTC", "2026-12-18T09:02:00Z"),
  twoHours: at("2h", "18 Dec 2026, 10:14 UTC", "2026-12-18T10:14:00Z"),
  hour: at("1h", "18 Dec 2026, 11:20 UTC", "2026-12-18T11:20:00Z"),
  minutes: at("25m", "18 Dec 2026, 11:55 UTC", "2026-12-18T11:55:00Z"),
} as const;

/** Maya's thread on the hero's button in the phone view, with replies. */
export const heroThread: DrawnThread = {
  id: "hero",
  author: commentPeople.maya,
  part: {
    kind: "instance",
    name: "Button · hero",
    frame: "mobile-light",
    sample: "action",
  },
  place: "exact",
  resolved: false,
  comments: [
    {
      author: commentPeople.maya,
      time: commentTimes.twoHours,
      text: "The hero button looks small on a phone. Could it fill the width?",
    },
    {
      author: commentPeople.sam,
      time: commentTimes.hour,
      text: "Agreed. Full width below 480px reads better.",
    },
    {
      author: commentPeople.cal,
      time: commentTimes.minutes,
      text: "I’ll make it full width on this branch.",
    },
  ],
};

/** Alex's thread on the heading in the desktop view, an element. */
export const headingThread: DrawnThread = {
  id: "heading",
  author: commentPeople.alex,
  part: {
    kind: "element",
    name: "Heading",
    frame: "desktop-light",
    sample: "title",
  },
  place: "exact",
  resolved: false,
  comments: [
    {
      author: commentPeople.alex,
      time: commentTimes.threeHours,
      text: "Could this heading use the display size, as on Pricing?",
    },
  ],
};

/** Sam's thread on the whole screen. */
export const screenThread: DrawnThread = {
  id: "screen",
  author: commentPeople.sam,
  part: { kind: "screen" },
  place: "exact",
  resolved: false,
  comments: [
    {
      author: commentPeople.sam,
      time: commentTimes.yesterday,
      text: "Should Home link to Pricing from the first section?",
    },
    {
      author: commentPeople.maya,
      time: commentTimes.yesterday,
      text: "Yes, as a second action beside the button.",
    },
  ],
};

/** The view of Home where Alex's thread on the banner started. */
const bannerView = "desktop-light";

/**
 * Where Alex's thread on the banner started: the branch at an older commit,
 * the one that an old link opens, on Home's Desktop · Light view.
 */
export const bannerOrigin: ThreadOrigin = {
  reference: publication.branch,
  commit: olderCommit.sha,
  screen: currentScreen.path,
  view: bannerView,
};

/** Alex's thread on a banner that the commit on the stage no longer has. */
export const bannerThread: DrawnThread = {
  id: "banner",
  author: commentPeople.alex,
  part: {
    kind: "instance",
    name: "Banner · promo",
    frame: bannerView,
    sample: "card",
  },
  place: "away",
  origin: bannerOrigin,
  resolved: false,
  comments: [
    {
      author: commentPeople.alex,
      time: commentTimes.threeDays,
      text: "Is this banner staying for the launch?",
    },
  ],
};

/** A resolved thread on the first card, which Cal answered. */
export const cardsThread: DrawnThread = {
  id: "cards",
  author: commentPeople.maya,
  part: {
    kind: "instance",
    name: "Card · feature",
    frame: "desktop-light",
    sample: "card",
  },
  place: "exact",
  resolved: true,
  comments: [
    {
      author: commentPeople.maya,
      time: commentTimes.twoDays,
      text: "The cards need more room between them.",
    },
    {
      author: commentPeople.cal,
      time: commentTimes.yesterday,
      text: "Done. The gap is 24px now.",
    },
  ],
};

/** The open threads of Home, newest first, as the list's read gives them. */
export const openThreads: readonly DrawnThread[] = [
  heroThread,
  headingThread,
  screenThread,
  bannerThread,
];

/** The resolved threads of Home. */
export const resolvedThreads: readonly DrawnThread[] = [cardsThread];
