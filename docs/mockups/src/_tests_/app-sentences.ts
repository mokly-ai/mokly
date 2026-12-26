import { providerMessages } from "../fixtures/product-states";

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
 * keys pane read by a member, by the heading of its keys. History for a commit
 * older than its page and History of uploads draw only rows, so they are
 * compared by the mark of the row it pins and by an upload's status. A deployment without the key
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
 * The key sheet over the viewer draws only the package's controls, so it is
 * compared by the labels of the cloud's own keys.
 * A lost or removed sandbox says its cause only in a log line, so each of
 * those drawings declares its line.
 */
export const sentences: Partial<
  Record<ScreenId, readonly SentenceDeclaration[]>
> = {
  "app/settings/billing/confirming": ["Confirming your subscription"],
  "app/settings/billing/confirming/project": ["Confirming your subscription"],
  "app/settings/billing/confirming/workspace": ["Confirming your subscription"],
  "app/settings/billing/repository-step": ["Confirming your subscription"],
  "app/settings/billing/cli-form": ["Confirming your subscription"],
  "app/settings/billing/viewer": ["Confirming your subscription"],
  "app/settings/billing/viewer/pull-request": ["Confirming your subscription"],
  "app/settings/billing/viewer/build": ["Confirming your subscription"],
  "app/settings/billing/viewer/agent": ["Confirming your subscription"],
  "app/settings/billing/admin": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "app/settings/billing/admin-free": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "app/settings/billing/on-hold/admin": [
    {
      sentence: "An owner manages billing.",
      constant: { file: "api/labels.ts", name: "ownerManagesBilling" },
    },
  ],
  "app/settings/billing/unavailable": ["Billing opens soon."],
  "app/settings/agents/unavailable": ["Logins open soon."],
  "app/settings/workspace-agents/unavailable": ["Logins open soon."],
  "app/settings/workspace-agents/member": [
    "Members without a login of their own use these.",
  ],
  "app/settings/workspace-agents/member/refused": ["Stopped working"],
  "app/viewer/branch/agent/reviewer": ["Session history"],
  "app/viewer/branch/agent/attached/reader": ["Session history"],
  "app/viewer/branch/agent/draft/model": [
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
  "app/viewer/branch/agent/reviewer/hidden": ["Session history"],
  "app/viewer/branch/agent/history/reviewer": ["Session history"],
  "app/viewer/branch/agent/unreadable": ["The agent branch couldn’t load"],
  "app/viewer/branch/agent/lost": [
    "The sandbox was lost. Edits that were not pushed are lost.",
  ],
  "app/viewer/branch/agent/lost/idle": [
    "The sandbox was removed after 14 days without use. Edits that were not pushed are lost.",
  ],
  "app/viewer/branch/agent/lost/branch-merged": [
    "The branch was merged, so its sandbox was removed. Edits that were not pushed are lost.",
  ],
  "app/viewer/branch/agent/lost/branch-deleted": [
    "The branch was deleted on GitHub, so its sandbox was removed. Edits that were not pushed are lost.",
  ],
  "app/viewer/branch/agent/new-branch/reading": ["Reading the branches"],
  "app/viewer/branch/agent/new-branch/reading/search": ["Reading the branches"],
  "app/viewer/branch/agent/new-branch/reading/failed": [
    "The branches couldn’t load",
    "Start from",
  ],
  "app/viewer/branch/agent/new-branch/limit": [
    "Two branches are running turns in this workspace. Try again when a turn ends.",
  ],
  "app/settings/sections/mac-app": ["Your name, email and GitHub connection"],
  "app/settings/project/no-builds": [
    {
      sentence: "This project publishes from CI.",
      constant: { file: "api/labels.ts", name: "publishesFromCi" },
    },
  ],
  "app/viewer/branch/build/reader/plan": [
    {
      sentence: "Ask an owner to upgrade to Team.",
      constant: { file: "api/labels.ts", name: "askAnOwnerToUpgrade" },
    },
  ],
  "app/viewer/branch/build/reader/queued": ["Waiting to start."],
  "app/viewer/pull-request/fork": [
    "Review this pull request’s screens locally.",
  ],
  // The install step for a member and for a reviewer draws no control, so its
  // heading and line are the page; a member keeps the way to the CLI form,
  // which the repository step's own drawings say too.
  "app/account/install-app/member": [
    "Install the Mokly app",
    "Ask an owner or admin to install it.",
    "Publish with the CLI instead",
  ],
  "app/account/install-app/reviewer": [
    "No projects yet",
    "Ask an owner or admin to create the first project.",
  ],
  // Upgrade refused for a deployment with no billing: the notice in place of
  // a refusal's cause is the page's subject, and no label carries it.
  "app/account/choose-repository/private/opens-soon": ["Billing opens soon."],
  // A provider's message on the entry screens: the toast is the page's
  // subject, and no label carries it. A refused start's description is the
  // refusal's own cause, which the shared copy of a form's failures says.
  "app/account/sign-in/github-refused": [providerMessages.github.refused],
  "app/account/sign-in/github-opens-soon": [
    providerMessages.github.opensSoon,
    providerMessages.emailInstead,
  ],
  "app/account/sign-in/google-refused": [providerMessages.google.refused],
  "app/account/sign-in/google-opens-soon": [
    providerMessages.google.opensSoon,
    providerMessages.emailInstead,
  ],
  "app/account/sign-up/github-refused": [providerMessages.github.refused],
  "app/account/sign-up/github-opens-soon": [
    providerMessages.github.opensSoon,
    providerMessages.emailInstead,
  ],
  "app/account/sign-up/google-refused": [providerMessages.google.refused],
  "app/account/sign-up/google-opens-soon": [
    providerMessages.google.opensSoon,
    providerMessages.emailInstead,
  ],
  "app/account/choose-repository/open": ["Publish with the CLI instead"],
  "app/account/choose-repository/one-account": ["Publish with the CLI instead"],
  "app/account/choose-repository/slug-taken": ["Publish with the CLI instead"],
  "app/account/callback/install-requested": [
    "Installation requested",
    "An owner of the GitHub organization approves it on GitHub.",
  ],
  "app/account/callback/install-conflict": [
    "This GitHub account is connected to another workspace",
    "Remove it from that workspace first.",
  ],
  "app/account/callback/install-denied": [
    "You don’t administer this GitHub account",
  ],
  "app/settings/github/member": ["Connected accounts"],
  "app/settings/project-keys/member": ["Active keys"],
  "app/settings/project-keys/member/empty": [
    "Ask a project admin to create one.",
  ],
  // The GitHub accounts fact's failed read says so beside its quiet retry,
  // and so does the install step's suspension whose link could not be read.
  "app/settings/workspace/accounts-unreadable": ["Couldn’t load"],
  "app/account/install-app/suspended-unreadable": ["Couldn’t load"],
  // The route's project read names itself in the frame's heading, for screen
  // readers, and the stage it answers for draws only placeholders.
  "app/viewer/loading/project": ["Opening your project"],
  // A view sandbox's start draws no control: the start's title is its subject.
  "app/viewer/branch/live/starting": ["Opening live screens"],
  "app/viewer/pull-request/live/starting": ["Opening live screens"],
  // The status of the cloud machine holds no control, so each state is
  // compared by its words.
  "app/viewer/menus/cloud-machine": [
    "Cloud machine",
    "Running",
    "Live screens",
    "After 10 min idle",
  ],
  "app/viewer/menus/cloud-machine/starting": [
    "Starting",
    "Installing dependencies",
    "Starting live screens",
  ],
  "app/viewer/menus/cloud-machine/paused": [
    "Paused",
    "Published screens",
    "Send Claude a message to start it again.",
  ],
  // History for a commit older than its page, and a project's uploads, draw
  // only rows, and no control: the pinned row's mark, which names the commit
  // the stage shows, and the one status of an upload are their subjects.
  "app/viewer/menus/command-palette/history/older": ["Current"],
  "app/viewer/menus/command-palette/history/uploads": ["Upload failed"],
  // The key sheet over the viewer draws only the package's controls, so the
  // labels of the cloud's keys for the Branches and History tabs are its
  // subject. They match the labels that the app gives the viewer.
  "app/viewer/branch/keys": ["Switch branch", "History"],
  // The command palette's search drawings draw only rows, and no control:
  // All's action that the search found, and the kind of the screen that it
  // found, are their subjects.
  "app/viewer/menus/command-palette/search": ["Copy link"],
  "app/viewer/menus/command-palette/screens/search": ["Screen"],
  // Signed-in apps in the desktop app's window draws only rows, so the mark
  // of the app's own sign-in is its subject, and the open menu of a row has
  // its one choice.
  "app/settings/signed-in-apps/desktop": ["This app"],
  "app/settings/signed-in-apps/revoke/menu": ["Revoke"],
  // Sign up while new accounts are closed draws no control in its panel: the
  // notice in the place of the form is its subject.
  "app/account/sign-up/closed": ["New accounts are closed for now."],
  // The operator's notice bar draws only its icon-only Close, and the notice
  // text is the configuration answer's, so the bar is compared by Close's
  // name.
  "app/viewer/branch/notice": ["Close notice"],
  "app/viewer/branch/notice/blue": ["Close notice"],
  "app/viewer/branch/notice/green": ["Close notice"],
  "app/viewer/branch/notice/amber": ["Close notice"],
};

/** What a free workspace's projects were said to be before the choice. */
const publicOnFree = {
  sentence: "Projects are public on the free plan.",
  constant: { file: "api/labels.ts", name: "publicOnFree" },
} as const;

/** The one-line notices that stood beside the provider controls. */
const githubNoticeLine =
  "GitHub sign-in opens soon. Continue with your email address.";
const googleNoticeLine =
  "Google sign-in opens soon. Continue with your email address.";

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
  "app/account/project-created": [publicOnFree],
  "app/account/choose-repository": [publicOnFree],
  "app/account/choose-repository/cli": [publicOnFree],
  // The notice line beside the provider control, which the toast replaced.
  "app/account/sign-in/github-opens-soon": [githubNoticeLine],
  "app/account/sign-up/github-opens-soon": [githubNoticeLine],
  "app/account/sign-in/google-opens-soon": [googleNoticeLine],
  "app/account/sign-up/google-opens-soon": [googleNoticeLine],
};
