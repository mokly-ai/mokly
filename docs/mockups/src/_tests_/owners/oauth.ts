import type { Owner } from "../app-regions";

/**
 * The approval page and the code page of the OAuth sign-in. The approval page
 * replaces the connect page for the desktop app too. Its words for each known
 * client, such as what Allow is doing while it runs, live with the list of
 * known clients, so the drawing of Allow at work answers to that list too. An
 * outside app has the same controls, and its own name in their words.
 */
export const oauthOwners = {
  "app/account/oauth-authorize": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-confirmation.tsx",
      "api/oauth_clients.ts",
    ],
  },
  "app/account/oauth-authorize/session-loading": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-screen.tsx",
      "screens/account/oauth-authorize-confirmation.tsx",
    ],
  },
  "app/account/oauth-authorize/desktop": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-confirmation.tsx"],
  },
  "app/account/oauth-authorize/desktop/done": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "app/account/oauth-authorize/outside": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-outside.tsx",
      "screens/account/oauth-authorize-confirmation.tsx",
    ],
  },
  "app/account/oauth-authorize/outside/verified": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-confirmation.tsx"],
  },
  "app/account/oauth-authorize/outside/local": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-confirmation.tsx"],
  },
  // The done state draws no control, so its title is declared as its sentence.
  "app/account/oauth-authorize/outside/local/done": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-outside.tsx"],
  },
  "app/account/oauth-authorize/outside-session-loading": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-outside.tsx",
      "screens/account/oauth-authorize-confirmation.tsx",
    ],
  },
  "app/account/oauth-authorize/outside-unreadable": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-outside.tsx"],
  },
  "app/account/oauth-code": {
    region: "panelled",
    files: ["screens/account/oauth-code-screen.tsx"],
  },
} as const satisfies Record<string, Owner>;
