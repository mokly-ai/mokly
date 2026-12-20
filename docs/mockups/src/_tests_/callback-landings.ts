/**
 * The shared sign-in landing has protocol-named outcomes rather than the
 * data-screen empty/loading/error taxonomy. Its canonical pending screen comes
 * first, and it is also the pending state of the email and desktop landings;
 * each provider's first outcome is a screen whose other outcomes are
 * its variants, so no screen carries more than four. The desktop landing is in
 * the app's window, which is signed out. The GitHub installation landings
 * follow, each a screen of its own because each says something the others do
 * not; a reader starts that flow signed in, so their header names the reader.
 */
export const callbackLandingPages = [
  { path: "account/callback", state: "pending" },
  { path: "account/callback/email-invalid", state: "invalid" },
  { path: "account/callback/email-invalid/expired", state: "expired" },
  { path: "account/callback/email-invalid/used", state: "used" },
  { path: "account/callback/email-invalid/failure", state: "failure" },
  { path: "account/callback/desktop-expired", state: "expired" },
  {
    path: "account/callback/desktop-expired/failure",
    state: "failure",
  },
  {
    path: "account/callback/install-requested",
    state: "requested",
    signedIn: true,
  },
  {
    path: "account/callback/install-conflict",
    state: "conflict",
    signedIn: true,
  },
  {
    path: "account/callback/install-denied",
    state: "denied",
    signedIn: true,
  },
  {
    path: "account/callback/install-setup",
    state: "pending",
    signedIn: true,
  },
  {
    path: "account/callback/install-authorize",
    state: "pending",
    signedIn: true,
  },
] as const;

/** The callback landing's screens and the exact order of their variants. */
export const callbackLandingScreens = [
  { path: "account/callback", variants: [] },
  {
    path: "account/callback/email-invalid",
    variants: [
      "account/callback/email-invalid/expired",
      "account/callback/email-invalid/used",
      "account/callback/email-invalid/failure",
    ],
  },
  {
    path: "account/callback/desktop-expired",
    variants: ["account/callback/desktop-expired/failure"],
  },
  { path: "account/callback/install-requested", variants: [] },
  { path: "account/callback/install-conflict", variants: [] },
  { path: "account/callback/install-denied", variants: [] },
  { path: "account/callback/install-setup", variants: [] },
  { path: "account/callback/install-authorize", variants: [] },
] as const;
