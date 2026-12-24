/**
 * The home copy that `docs/protocol/cloud/site-copy.md` approves.
 *
 * The hero renders `HOME_HERO`, the home page's description repeats the lead
 * and every social card closes with the heading. The home sections render the
 * other parts, and the home's Markdown copy repeats all of them. Each is
 * written once here, so a change reaches the page, search results, shared
 * links and the Markdown copy in the same edit.
 */

import { SITE_PATHS } from "./navigation.js";

/** The approved home hero: its heading and lead. */
export const HOME_HERO = {
  heading: "Design",
  lead: "Work with your agents to create stunning designs, built from your existing code.",
} as const;

/** The features intro: the two-line heading and the lead. */
export const HOME_FEATURES = {
  heading: "Browse, review, edit.",
  headingSecondLine: "One place for all of it.",
  lead: "Every branch becomes a catalogue your whole team can open.",
} as const;

/** A link that a home section draws as a button. */
export interface HomeAction {
  readonly href: string;
  readonly label: string;
}

/** The copy of one feature module: its kicker, heading, body and action. */
export interface HomeModuleCopy {
  readonly action?: HomeAction;
  readonly body: string;
  readonly index: string;
  readonly kicker: string;
  readonly title: string;
}

/** The three feature modules, in the order the page draws them. */
export const HOME_MODULES = {
  browse: {
    action: { href: SITE_PATHS.gallery, label: "See real projects" },
    body: "Each branch and pull request publishes a catalogue built from your real components. Changes shows what moved, and the check on the pull request counts it.",
    index: "01",
    kicker: "Browse",
    title: "A visual diff for every branch.",
  },
  review: {
    body: "Each comment is tied to the component it is about, so it stays put when the layout changes. Approve when it is right, in step with the pull request review.",
    index: "02",
    kicker: "Review",
    title: "Sticky comments.",
  },
  edit: {
    body: "An agent edits the mockup source in a live branch session. Click an element to bring it into the conversation, then publish back to the branch.",
    index: "03",
    kicker: "Edit",
    title: "Ask for the change beside the screen.",
  },
} as const satisfies Readonly<Record<string, HomeModuleCopy>>;

/** The open foundation: its kicker, two-line heading, body and facts. */
export const HOME_FOUNDATION = {
  body: "Author locally with the open-source Mokly CLI. Keep your screens in Git and host the catalogue anywhere. The cloud adds hosting, review and the agent; it never owns the source.",
  facts: [
    "@mokly/mokly",
    "MIT license",
    "The CLI runs locally",
    "Host the catalogue anywhere",
  ],
  heading: "Your screens.",
  headingSecondLine: "Your building blocks.",
  kicker: "An open foundation",
} as const;

/** One fact of the open foundation, such as `MIT license`. */
export type HomeFact = (typeof HOME_FOUNDATION.facts)[number];

/** The three steps that close the open foundation, in order. */
export const HOME_STEPS = [
  {
    body: "Author with React and your shared components.",
    title: "Shape the next screen.",
  },
  {
    body: "Open the pull request check to review the screens that changed.",
    title: "Publish the branch.",
  },
  {
    body: "Keep comments and approvals with the pull request.",
    title: "Build from a shared decision.",
  },
] as const;

/** The heading of one step, such as `Publish the branch.` */
export type HomeStepTitle = (typeof HOME_STEPS)[number]["title"];
