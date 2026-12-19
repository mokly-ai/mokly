import type { ScreenId } from "./app-owners";

/** A sentence written directly or reached through one named shared constant. */
export type SentenceDeclaration =
  string | { sentence: string; constant: { file: string; name: string } };

/**
 * Exact sentences whose parity matters beyond controls, options and titles.
 *
 * The label comparison reads buttons, segmented options and state titles, and
 * some of the Billing pane's pages draw none of them. The Checkout landing
 * over the page it left describes its progress. The admin reading and the
 * unconfigured deployment each show one sentence. The suite compares those
 * sentences in the drawing and in the source that owns it. A page can also
 * name essential prose beside a title, such as the copy for the Free plan,
 * a build failure or queue, a fork, or a member without a project API key.
 * It can name an account panel heading, which the control comparison does
 * not read. The member's install step and the installation landings can use
 * these declarations for their headings and sentences.
 * The GitHub accounts pane read by a member draws no control either, so it is
 * compared by the heading its accounts sit under, and so is the Project API
 * keys pane read by a member, by the heading of its keys. History for a publication
 * older than its page draws only rows, so it is compared by the line of the
 * row it pins. A deployment without the key
 * that seals logins says that logins open soon in each Agents pane, with no
 * control, and a member reads the workspace's Agents pane with no control, so
 * those drawings are compared by the pane's own line and the badge of a
 * refused login. A reviewer reads an agent branch's session with no control
 * of the Agent tab's own that carries words, also after hiding every tab and
 * with the session history open, so those drawings are compared by the name
 * of the tab row's session history, which the reviewer keeps. The waits and the failed reads of the Agent tab
 * and of the New branch dialog say their messages where the label reader
 * does not look, in a failure title, in the dialog's top row and in its
 * Start from list, or in a refusal's cause, so each drawing declares them.
 * The open model menu draws its groups and its choices as menu rows, which
 * the label comparison does not read, so that drawing names each of them.
 */
export const sentences: Partial<
  Record<ScreenId, readonly SentenceDeclaration[]>
> = {
  "product/settings/billing/confirming": ["Confirming your subscription"],
  "product/settings/billing/confirming/project": [
    "Confirming your subscription",
  ],
  "product/settings/billing/confirming/workspace": [
    "Confirming your subscription",
  ],
  "product/settings/billing/repository-step": ["Confirming your subscription"],
  "product/settings/billing/cli-form": ["Confirming your subscription"],
  "product/settings/billing/viewer": ["Confirming your subscription"],
  "product/settings/billing/viewer/pull-request": [
    "Confirming your subscription",
  ],
  "product/settings/billing/viewer/build": ["Confirming your subscription"],
  "product/settings/billing/viewer/agent": ["Confirming your subscription"],
  "product/settings/billing/admin": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "product/settings/billing/admin-free": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "product/settings/billing/on-hold/admin": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "product/settings/billing/unavailable": ["Billing opens soon."],
  "product/settings/agents/unavailable": ["Logins open soon."],
  "product/settings/workspace-agents/unavailable": ["Logins open soon."],
  "product/settings/workspace-agents/member": [
    "Members without a login of their own use these.",
  ],
  "product/settings/workspace-agents/member/refused": ["Stopped working"],
  "product/viewer/standalone/agent/reviewer": ["Session history"],
  "product/viewer/standalone/agent/draft/model": [
    "Model",
    "Effort",
    "Opus",
    "Sonnet",
    "Haiku",
    "Low",
    "Medium",
    "High",
    "Extra high",
    "Max",
  ],
  "product/viewer/standalone/agent/reviewer/hidden": ["Session history"],
  // The machine-place review: Alex's detached machine and the branch that
  // Cal's machine runs, read with no control of the Agent tab's own, and
  // the branch selector, whose rows are links.
  "product/viewer/standalone/agent/machine-place/option-b/detached": [
    "Session history",
  ],
  "product/viewer/standalone/agent/machine-place/option-c/member": [
    "Session history",
  ],
  "product/viewer/standalone/agent/machine-place/option-a/selector": [
    "Branches and pull requests",
  ],
  "product/viewer/standalone/agent/machine-place/option-b/selector": [
    "Branches and pull requests",
  ],
  "product/viewer/standalone/agent/machine-place/option-c/selector": [
    "Branches and pull requests",
  ],
  "product/viewer/standalone/agent/history/reviewer": ["Session history"],
  "product/viewer/standalone/agent/unreadable": [
    "The agent branch couldn’t load",
  ],
  "product/viewer/standalone/agent/new-branch/reading": [
    "Reading the branches",
  ],
  "product/viewer/standalone/agent/new-branch/reading/search": [
    "Reading the branches",
  ],
  "product/viewer/standalone/agent/new-branch/reading/failed": [
    "The branches couldn’t load",
    "Start from",
  ],
  "product/viewer/standalone/agent/new-branch/limit": [
    "Two branches are running turns in this workspace. Try again when a turn ends.",
  ],
  "product/settings/sections/mac-app": [
    "Your name, email and GitHub connection",
  ],
  "product/settings/project/no-builds": [
    {
      sentence: "This project publishes from CI.",
      constant: { file: "api/labels.ts", name: "publishesFromCi" },
    },
  ],
  "product/viewer/standalone/build/lockfile": [
    "Mokly installs with npm, pnpm or Yarn.",
  ],
  "product/viewer/standalone/build/reader/plan": [
    {
      sentence: "Ask an owner to upgrade to Team.",
      constant: { file: "api/labels.ts", name: "askAnOwnerToUpgrade" },
    },
  ],
  "product/viewer/standalone/build/reader/queued": ["Waiting to start."],
  "product/viewer/pull-request/fork": [
    "Review this pull request’s screens locally.",
  ],
  // The install step for a member and for a reviewer draws no control, so its
  // heading and line are the page; a member keeps the way to the CLI form,
  // which the repository step's own drawings say too.
  "product/account/install-app/member": [
    "Install the Mokly app",
    "Ask an owner or admin to install it.",
    "Publish with the CLI instead",
  ],
  "product/account/install-app/reviewer": [
    "No projects yet",
    "Ask an owner or admin to create the first project.",
  ],
  // Upgrade refused for a deployment with no billing: the notice in place of
  // a refusal's cause is the page's subject, and no label carries it.
  "product/account/choose-repository/private/opens-soon": [
    "Billing opens soon.",
  ],
  "product/account/choose-repository/open": ["Publish with the CLI instead"],
  "product/account/choose-repository/one-account": [
    "Publish with the CLI instead",
  ],
  "product/account/choose-repository/slug-taken": [
    "Publish with the CLI instead",
  ],
  "product/account/callback/install-requested": [
    "Installation requested",
    "An owner of the GitHub organization approves it on GitHub.",
  ],
  "product/account/callback/install-conflict": [
    "This GitHub account is connected to another workspace",
    "Remove it from that workspace first.",
  ],
  "product/account/callback/install-denied": [
    "You don’t administer this GitHub account",
  ],
  "product/settings/github/member": ["Connected accounts"],
  "product/settings/project-keys/member": ["Active keys"],
  "product/settings/project-keys/member/empty": [
    "Ask a project admin to create one.",
  ],
  // The GitHub accounts fact's failed read says so beside its quiet retry,
  // and so does the install step's suspension whose link could not be read.
  "product/settings/workspace/accounts-unreadable": ["Couldn’t load"],
  "product/account/install-app/suspended-unreadable": ["Couldn’t load"],
  // The route's project read names itself in the frame's heading, for screen
  // readers, and the stage it answers for draws only placeholders.
  "product/viewer/standalone/project-loading": ["Opening your project"],
  // History for a publication older than its page draws only rows, and no
  // control: the pinned row's line, which names the publication the stage
  // shows, is the page's subject.
  "product/viewer/history/older": ["Current publication"],
  // Signed-in apps in the desktop app's window draws only rows, so the mark
  // of the app's own sign-in is its subject, and the open menu of a row has
  // its one choice.
  "product/settings/signed-in-apps/desktop": ["This app"],
  "product/settings/signed-in-apps/revoke/menu": ["Revoke"],
};

/** What a free workspace's projects were said to be before the choice. */
const publicOnFree = {
  sentence: "Projects are public on the free plan.",
  constant: { file: "api/labels.ts", name: "publicOnFree" },
} as const;

/**
 * Sentences deliberately removed from a drawing. Each must stay out of both the
 * generated page and the source that owns the running screen, whether that
 * source writes the sentence or reaches for the constant that holds it. A
 * sentence with no shared home is declared as itself. The two setup forms
 * draw the visibility choice in place of the free plan's sentence, which only
 * the Workspace pane keeps.
 */
export const droppedSentences: Partial<
  Record<ScreenId, readonly SentenceDeclaration[]>
> = {
  "product/account/project-created": [publicOnFree],
  "product/account/choose-repository": [publicOnFree],
  "product/account/choose-repository/cli": [publicOnFree],
};
