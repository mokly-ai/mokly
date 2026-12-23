import type { ProductSituation } from "../product-situation";

export const accountEntrySituations = [
  // The desktop app's window draws its own entry beside sign in and sign up:
  // one action that opens the browser, and the same entry while it waits.
  {
    path: "app/account/sign-in/desktop",
    family: "account",
    screen: "sign-in",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "app/account/sign-in/desktop/waiting",
    family: "account",
    screen: "sign-in",
    name: "waiting",
    parent: "app/account/sign-in/desktop",
    states: ["default"],
  },
  {
    path: "app/account/sign-up/desktop",
    family: "account",
    screen: "sign-up",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "app/account/sign-up/desktop/waiting",
    family: "account",
    screen: "sign-up",
    name: "waiting",
    parent: "app/account/sign-up/desktop",
    states: ["default"],
  },
  // The approval page while the session read runs. The page already draws its
  // four variants, so the wait is a screen beside it, and its controls wait
  // disabled.
  {
    path: "app/account/oauth-authorize/session-loading",
    family: "account",
    screen: "oauth-authorize",
    name: "session-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  // The approval page for the desktop app, which replaces the connect page,
  // and the same page once Allow has handed the code to the app.
  {
    path: "app/account/oauth-authorize/desktop",
    family: "account",
    screen: "oauth-authorize",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "app/account/oauth-authorize/desktop/done",
    family: "account",
    screen: "oauth-authorize",
    name: "done",
    parent: "app/account/oauth-authorize/desktop",
    states: ["default"],
  },
  // The approval page for an app outside Mokly, with Allow at work and
  // refused as its states, and the checked app as its variant. The app on
  // this computer has a done state, so it is a screen beside the page.
  {
    path: "app/account/oauth-authorize/outside",
    family: "account",
    screen: "oauth-authorize",
    name: "outside",
    states: ["default", "loading", "error"],
  },
  {
    path: "app/account/oauth-authorize/outside/verified",
    family: "account",
    screen: "oauth-authorize",
    name: "verified",
    parent: "app/account/oauth-authorize/outside",
    states: ["default"],
  },
  {
    path: "app/account/oauth-authorize/outside/local",
    family: "account",
    screen: "oauth-authorize",
    name: "local",
    parent: "app/account/oauth-authorize/outside",
    states: ["default"],
  },
  // The page that the browser keeps once Allow has opened an app through its
  // custom scheme, so the drawing of that app is a screen beside the page.
  {
    path: "app/account/oauth-authorize/outside/local/done",
    family: "account",
    screen: "oauth-authorize",
    name: "done",
    parent: "app/account/oauth-authorize/outside/local",
    states: ["default"],
  },
  // The outside approval while the session read runs, before the server
  // names the app, and the failed read of the app: screens beside the page.
  {
    path: "app/account/oauth-authorize/outside-session-loading",
    family: "account",
    screen: "oauth-authorize",
    name: "outside-session-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/account/oauth-authorize/outside-unreadable",
    family: "account",
    screen: "oauth-authorize",
    name: "outside-unreadable",
    sibling: true,
    states: ["default"],
  },
  // Continue with GitHub's write on each entry screen, a screen beside it
  // like the other GitHub situations.
  {
    path: "app/account/sign-in/github-connecting",
    family: "account",
    screen: "sign-in",
    name: "github-connecting",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/account/sign-up/github-connecting",
    family: "account",
    screen: "sign-up",
    name: "github-connecting",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/account/sign-in/github-refused",
    family: "account",
    screen: "sign-in",
    name: "github-refused",
    states: ["default"],
  },
  {
    path: "app/account/sign-up/github-refused",
    family: "account",
    screen: "sign-up",
    name: "github-refused",
    states: ["default"],
  },
  {
    path: "app/account/sign-in/github-opens-soon",
    family: "account",
    screen: "sign-in",
    name: "github-opens-soon",
    states: ["default"],
  },
  {
    path: "app/account/sign-up/github-opens-soon",
    family: "account",
    screen: "sign-up",
    name: "github-opens-soon",
    states: ["default"],
  },
  // Sign up while the operator closes new accounts: the notice in place of
  // the form.
  {
    path: "app/account/sign-up/closed",
    family: "account",
    screen: "sign-up",
    name: "closed",
    states: ["default"],
  },
  {
    path: "app/account/sign-in/address-refused",
    family: "account",
    screen: "sign-in",
    name: "address-refused",
    states: ["default"],
  },
  {
    path: "app/account/sign-up/address-refused",
    family: "account",
    screen: "sign-up",
    name: "address-refused",
    states: ["default"],
  },
  // Sign in's password section, where the configuration answer names a shared
  // account: a screen beside sign in. Its empty state before the reader types,
  // its refused password and its refused write are its variants, and its
  // write is a screen beside it.
  {
    path: "app/account/sign-in/preview-password",
    family: "account",
    screen: "sign-in",
    name: "preview-password",
    states: ["default", "empty"],
  },
  {
    path: "app/account/sign-in/preview-password/password-refused",
    family: "account",
    screen: "sign-in",
    name: "password-refused",
    parent: "app/account/sign-in/preview-password",
    states: ["default"],
  },
  {
    path: "app/account/sign-in/preview-password/failure",
    family: "account",
    screen: "sign-in",
    name: "failure",
    parent: "app/account/sign-in/preview-password",
    states: ["default"],
  },
  {
    path: "app/account/sign-in/preview-password/signing-in",
    family: "account",
    screen: "sign-in",
    name: "signing-in",
    parent: "app/account/sign-in/preview-password",
    sibling: true,
    states: ["default"],
    pending: true,
  },
] as const satisfies readonly ProductSituation[];
