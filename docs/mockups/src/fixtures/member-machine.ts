import type { ChangedFile } from "./agent-files";
import type { FinishedTurnFacts } from "./agent-session";
import { members } from "./product";

/**
 * Mockup-only facts of the machine-place review: Cal ran `mokly connect` on
 * his own sandbox, `cal-e2b-dev`, whose checkout is on the agent branch
 * `feature/pricing-cards`. That branch also has its Mokly sandbox, where
 * Alex runs a session of his own. Alex connected his laptop, `alex-mbp`,
 * whose checkout is detached during a rebase. Never import these into the
 * app.
 */

/** The agent branch that Cal's machine has checked out. */
export const pricingBranch = {
  name: "feature/pricing-cards",
  from: "main",
  commits: 3,
} as const;

/** One connected machine: its label, its member and its checkout. */
export interface MemberMachine {
  id: string;
  label: string;
  member: string;
  /** The checkout's branch, or the commit of a detached checkout. */
  checkout: { branch: string } | { detachedAt: string };
}

/** Cal's own sandbox, on the agent branch. */
export const calMachine = {
  id: "cal-e2b-dev",
  label: "cal-e2b-dev",
  member: members[0].name,
  checkout: { branch: pricingBranch.name },
} as const satisfies MemberMachine;

/** Alex's laptop, detached during a rebase. */
export const alexMachine = {
  id: "alex-mbp",
  label: "alex-mbp",
  member: members[1].name,
  checkout: { detachedAt: "4be21c9" },
} as const satisfies MemberMachine;

/** The sessions of the review: where each runs, and who started it. */
export const machineSessions = {
  /** Cal's session on his machine. */
  heights: { id: "heights", title: "Card heights", starter: members[0].name },
  /** Alex's session in the branch's Mokly sandbox. */
  copy: { id: "copy", title: "Pricing copy", starter: members[1].name },
  /** Alex's session on his detached laptop. */
  price: { id: "price", title: "Bolder price", starter: members[1].name },
} as const;

/** A session of the review, by its key. */
export type MachineSessionKey = keyof typeof machineSessions;

/** The one file that the drawn turns change. */
const pricingFiles: readonly ChangedFile[] = [
  {
    name: "pricing.css",
    path: "src/styles/pricing.css",
    lines: [
      ["hunk", "@@ -12,6 +12,7 @@"],
      ["same", ".pricing-card {"],
      ["add", "  align-self: stretch;"],
      ["same", "}"],
    ],
  },
];

/** Cal's finished turn on his machine. */
export const heightsTurn = {
  prompt: "Give the three pricing cards one height",
  steps: [
    { kind: "message", text: "I’ll find the pricing cards first." },
    { kind: "read", verb: "Read", target: "src/screens/pricing.tsx" },
    { kind: "read", verb: "Read", target: "src/styles/pricing.css" },
    { kind: "edit", verb: "Edited", target: "src/styles/pricing.css" },
    { kind: "view", verb: "Rendered", target: "pricing · Light and Dark" },
    { kind: "run", verb: "Ran", target: "git push" },
  ],
  reply: "Done. The three pricing cards now share one height.",
  points: [
    ["Set ", { code: ".pricing-card" }, " to stretch in its row."],
    ["Checked Pricing in light and dark."],
    ["Committed and pushed ", pricingBranch.name, "."],
  ],
  time: "1m 12s",
  files: pricingFiles,
} as const satisfies FinishedTurnFacts;

/** The file that Alex's sandbox turn changes. */
const copyFiles: readonly ChangedFile[] = [
  {
    name: "pricing.tsx",
    path: "src/screens/pricing.tsx",
    lines: [
      ["hunk", "@@ -24,7 +24,7 @@"],
      ["del", '  description="Everything a growing team needs to ship"'],
      ["add", '  description="For growing teams"'],
    ],
  },
];

/** Alex's finished turn in the branch's Mokly sandbox. */
export const copyTurn = {
  prompt: "Shorten the plan descriptions on the pricing cards",
  steps: [
    { kind: "read", verb: "Read", target: "src/screens/pricing.tsx" },
    { kind: "edit", verb: "Edited", target: "src/screens/pricing.tsx" },
    { kind: "view", verb: "Rendered", target: "pricing · Light" },
    { kind: "run", verb: "Ran", target: "git push" },
  ],
  reply: "Each plan description is now one line.",
  points: [
    ["Shortened the three descriptions in ", { code: "pricing.tsx" }, "."],
    ["Committed and pushed ", pricingBranch.name, "."],
  ],
  time: "44s",
  files: copyFiles,
} as const satisfies FinishedTurnFacts;

/** Alex's finished turn on his detached laptop, which pushes nothing. */
export const priceTurn = {
  prompt: "Try a bolder price on the Team card",
  steps: [
    { kind: "read", verb: "Read", target: "src/styles/pricing.css" },
    { kind: "edit", verb: "Edited", target: "src/styles/pricing.css" },
    { kind: "view", verb: "Rendered", target: "pricing · Light" },
  ],
  reply: "The Team card’s price is now semibold.",
  points: [
    ["Changed ", { code: ".price" }, " to semibold."],
    ["Checked Pricing in light."],
  ],
  time: "38s",
  files: pricingFiles,
} as const satisfies FinishedTurnFacts;

/** The words that the three options add to the viewer. */
export const machineCopy = {
  /** The branch selector's group of machines under option B. */
  group: "Machines",
  /** What a machine's row and line say of its checkout. */
  detached: "Detached",
  detachedAt: "Detached at",
  /** The word before a machine's checkout branch in its branch line. */
  on: "On",
  /** The word before the machine in the machine line. */
  runsOn: "Runs on",
  /** The source choice of option A, in the stage's tag row. */
  source: "Screens from",
  sandbox: "Sandbox",
  /** A branch row whose screens come from the sandbox and a machine. */
  bothSources: (machine: string) => "Live · Sandbox and " + machine,
  /** A branch row whose screens come from a machine in its place. */
  liveOn: (machine: string) => "Live on " + machine,
  /** In the composer's place under option C, for another member. */
  runsBranch: (member: string, machine: string) =>
    member + " runs this branch on " + machine + ".",
};

/** What a machine's row says: its member, then its branch or Detached. */
export function machineDetail(machine: MemberMachine): string {
  return (
    machine.member +
    " · " +
    ("branch" in machine.checkout
      ? machine.checkout.branch
      : machineCopy.detached)
  );
}
