import type { Owner } from "../app-regions";

/**
 * Sign in's password section, which the application draws from a module of
 * its own once it reads its configuration answer. The entry screen and its
 * provider module write the rest of the panel: the GitHub and Google actions
 * and the email form, which stay at rest on every page of the section but its
 * empty state, where the email form is empty too. That state answers to the
 * section, as every state answers to its screen.
 */
const passwordSection = {
  region: "panelled",
  files: [
    "screens/account/entry-screen.tsx",
    "screens/account/entry-providers.tsx",
    "screens/account/preview-password.tsx",
  ],
} as const satisfies Owner;

/**
 * The entry screen and its provider module, which write every control label of
 * sign in and sign up and the provider toast's words.
 */
const entryScreen = {
  region: "panelled",
  files: [
    "screens/account/entry-screen.tsx",
    "screens/account/entry-providers.tsx",
  ],
} as const satisfies Owner;

export const accountOwners = {
  "app/account/sign-in": entryScreen,
  "app/account/sign-up": entryScreen,
  // Continue with GitHub while its write runs. The same screen writes its
  // working word, the operation screen readers hear and the email control's
  // resting label.
  "app/account/sign-in/github-connecting": entryScreen,
  "app/account/sign-up/github-connecting": entryScreen,
  // The start Mokly refused. The screen writes every label on the page, each
  // at rest, and the provider module writes the toast's title, because the
  // toast says what happened and the control returns to rest.
  "app/account/sign-in/github-refused": entryScreen,
  "app/account/sign-up/github-refused": entryScreen,
  // GitHub sign-in before it is open. Nothing failed, so the page draws no way
  // back; the provider module writes the toast's words, and the screen every
  // control label on it.
  "app/account/sign-in/github-opens-soon": entryScreen,
  "app/account/sign-up/github-opens-soon": entryScreen,
  // Continue with Google's write, its refusal and its closed way in: the same
  // modules write them as they write GitHub's.
  "app/account/sign-in/google-connecting": entryScreen,
  "app/account/sign-up/google-connecting": entryScreen,
  "app/account/sign-in/google-refused": entryScreen,
  "app/account/sign-up/google-refused": entryScreen,
  "app/account/sign-in/google-opens-soon": entryScreen,
  "app/account/sign-up/google-opens-soon": entryScreen,
  // The entry screen owns the address refusal. The provider module still
  // owns the other controls' labels.
  "app/account/sign-in/address-refused": entryScreen,
  "app/account/sign-up/address-refused": entryScreen,
  // Sign up while new accounts are closed: the notice is the page's subject,
  // and the switch under the panel is the one way on.
  "app/account/sign-up/closed": {
    region: "panelled",
    files: [
      "screens/account/entry-screen.tsx",
      "screens/account/entry-copy.ts",
    ],
  },
  "app/account/sign-in/preview-password": passwordSection,
  "app/account/sign-in/preview-password/password-refused": passwordSection,
  "app/account/sign-in/preview-password/failure": passwordSection,
  "app/account/sign-in/preview-password/signing-in": passwordSection,
  // Sign in in the Mac app draws the desktop entry; the window buttons over
  // the header are the window's, and the header holds no control of its own.
  "app/account/sign-in/mac-app": {
    region: "panelled",
    files: ["screens/account/desktop-entry-screen.tsx"],
  },
  // The desktop app's window draws its own entry, a module of its own that
  // writes both of its labels.
  "app/account/sign-in/desktop": {
    region: "panelled",
    files: ["screens/account/desktop-entry-screen.tsx"],
  },
  "app/account/sign-in/desktop/waiting": {
    region: "panelled",
    files: ["screens/account/desktop-entry-screen.tsx"],
  },
  "app/account/sign-up/desktop": {
    region: "panelled",
    files: ["screens/account/desktop-entry-screen.tsx"],
  },
  "app/account/sign-up/desktop/waiting": {
    region: "panelled",
    files: ["screens/account/desktop-entry-screen.tsx"],
  },
  "app/account/magic-link": {
    region: "panelled",
    files: ["screens/account/magic-link-screen.tsx"],
  },
  "app/account/callback": {
    region: "panelled",
    files: ["screens/account/callback-screen.tsx"],
  },
  // The desktop landing's failures in the app's window, whose pending state is
  // the shared landing's. The landing is a module of its own, which writes its
  // one way on.
  "app/account/callback/desktop-expired": {
    region: "panelled",
    files: ["screens/account/desktop-callback-screen.tsx"],
  },
  // The GitHub installation landings each have a module of their own: the
  // setup landing draws the request, and the authorization callback draws its
  // two refusals. Each page is compared by what its heading and line say.
  "app/account/callback/install-requested": {
    region: "panelled",
    files: ["screens/account/github-install-screen.tsx"],
  },
  "app/account/callback/install-conflict": {
    region: "panelled",
    files: ["screens/account/github-callback-screen.tsx"],
  },
  "app/account/callback/install-denied": {
    region: "panelled",
    files: ["screens/account/github-callback-screen.tsx"],
  },
  // The same two landings while they complete the installation: the setup
  // landing and the authorization callback each name it in a wait of its own.
  "app/account/callback/install-setup": {
    region: "panelled",
    files: ["screens/account/github-install-screen.tsx"],
  },
  "app/account/callback/install-authorize": {
    region: "panelled",
    files: ["screens/account/github-callback-screen.tsx"],
  },
  "app/account/create-workspace": {
    region: "panelled",
    files: ["screens/account/create-workspace-screen.tsx"],
  },
  "app/account/create-workspace/slug": {
    region: "panelled",
    files: ["screens/account/create-workspace-screen.tsx"],
  },
  "app/account/create-workspace/suggestion-loading": {
    region: "panelled",
    files: ["screens/account/create-workspace-screen.tsx"],
  },
  "app/account/create-workspace/creating": {
    region: "panelled",
    files: ["screens/account/create-workspace-screen.tsx"],
  },
  "app/account/create-workspace/returning": {
    region: "panelled",
    files: ["screens/account/create-workspace-screen.tsx"],
  },
  "app/account/install-app": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  // The step read by a member and by a reviewer. Neither draws a control, so
  // each is compared by the lines it says, which the step will write.
  "app/account/install-app/member": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  "app/account/install-app/reviewer": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  // The suspension whose link could not be read: the step's own drawing, and
  // the suspension's own module answers for the failure beside the fact and
  // its retry.
  "app/account/install-app/suspended-unreadable": {
    region: "panelled",
    files: [
      "screens/account/install-screen.tsx",
      "screens/account/install-suspension.tsx",
    ],
  },
  // The suspension while its link is read, and Install on GitHub's write:
  // the step's own drawings, so its own module answers for both.
  "app/account/install-app/suspended-loading": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  "app/account/install-app/installing": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  // The step in the desktop app's window keeps Install on GitHub, which the
  // step's own module writes; only where it leads and its glyph change.
  "app/account/install-app/desktop": {
    region: "panelled",
    files: ["screens/account/install-screen.tsx"],
  },
  // An installation that arrived from GitHub with no flow behind it. Its
  // workspace choice and its candidate flow are a module of their own.
  "app/account/install-app/connect": {
    region: "panelled",
    files: ["screens/account/connect-screen.tsx"],
  },
  "app/account/install-app/connect/one-workspace": {
    region: "panelled",
    files: ["screens/account/connect-screen.tsx"],
  },
  "app/account/install-app/connect/connecting": {
    region: "panelled",
    files: ["screens/account/connect-screen.tsx"],
  },
  "app/account/project-created": {
    region: "panelled",
    files: [
      "screens/account/project-created-screen.tsx",
      "screens/app/project-route.tsx",
    ],
  },
  // The private projects the two setup forms create on Team: the screen's own
  // drawings, whose controls its own module writes.
  "app/account/project-created/private": {
    region: "panelled",
    files: ["screens/account/project-created-screen.tsx"],
  },
  "app/account/project-created/private-cli": {
    region: "panelled",
    files: ["screens/account/project-created-screen.tsx"],
  },
  "app/account/invitation-accept": {
    region: "panelled",
    files: ["screens/account/invitation-accept-screen.tsx"],
  },
  "app/account/invitation-accept/expired": {
    region: "panelled",
    files: ["screens/account/invitation-accept-screen.tsx"],
  },
  "app/account/invitation-accept/open-error": {
    region: "panelled",
    files: ["screens/account/invitation-accept-screen.tsx"],
  },
  "app/not-found": {
    region: "recovery",
    files: ["screens/app/not-found-screen.tsx"],
  },
} as const satisfies Record<string, Owner>;
