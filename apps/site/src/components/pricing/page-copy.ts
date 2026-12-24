/**
 * The pricing page copy that is not a plan fact or a question: the section
 * boxes, the three plan frames and the section headings. The page renders
 * it, and the pricing page's Markdown copy repeats it, so each line is
 * written once. The facts come from `plan-facts.ts`, in the words of the
 * site mockup `marketing-site/pricing`.
 */

import { APP_PATHS, SITE_PATHS } from "../../navigation.js";

import type { PricingPlanKey } from "./compare-rows.js";
import { TRIAL_SPAN } from "./plan-facts.js";

/** A link that a plan frame or a section draws as a button. */
export interface PricingAction {
  readonly href: string;
  readonly label: string;
}

/** The copy of one plan frame. Team's price comes from `TEAM_SEATS`. */
export interface PricingPlanCopy {
  readonly action: PricingAction;
  readonly features: readonly string[];
  readonly fine?: string;
  readonly id: string;
  readonly name: string;
  readonly price?: { readonly amount: string; readonly note: string };
  readonly summary: string;
}

/** The two section boxes that group the plan frames. */
export const PRICING_BOXES = {
  cli: { meta: "@mokly/mokly", tag: "Mokly CLI" },
  cloud: { meta: "Every workspace is on a plan", tag: "Mokly Cloud" },
} as const;

/** The plan frames, keyed as the compare columns key them. */
export const PRICING_PLANS: Readonly<Record<PricingPlanKey, PricingPlanCopy>> =
  {
    openSource: {
      action: { href: SITE_PATHS.docs, label: "Docs" },
      features: [
        "Author and build locally.",
        "Keep your screens in Git.",
        "Host the static catalogue anywhere.",
      ],
      id: "open-source",
      name: "Open source",
      price: { amount: "$0", note: "MIT license" },
      summary: "For building catalogues locally.",
    },
    free: {
      action: { href: APP_PATHS.signUp, label: "Create an account" },
      features: [
        "Unlimited projects and seats.",
        "Publish and build public projects in the cloud.",
        "An owner can upgrade to Team in Settings.",
      ],
      id: "free",
      name: "Free",
      price: { amount: "$0", note: "Every project is public." },
      summary: "For open-source catalogues.",
    },
    team: {
      action: { href: APP_PATHS.signUp, label: `Start a ${TRIAL_SPAN} trial` },
      features: [
        "Private projects in the same workspace.",
        "New projects start private.",
        "Publish and build private projects in the cloud.",
        "One trial per workspace.",
      ],
      fine: "In US dollars, before tax.",
      id: "team",
      name: "Team",
      summary: "For teams with private catalogues.",
    },
  };

/** The headings of the compare table and the questions, with the docs link. */
export const PRICING_SECTIONS = {
  compare: "Compare the plans.",
  plans: "Plans",
  questions: "Questions,",
  questionsSecondLine: "resolved.",
  questionsAction: {
    href: "/docs/cloud/plans-and-billing/",
    label: "Read Plans and billing",
  },
} as const;
