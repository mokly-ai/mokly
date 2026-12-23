import type { Owner } from "../app-regions";

/**
 * The approval page and the code page of the OAuth sign-in. The approval page
 * replaces the connect page for the desktop app too. Its words for each known
 * client, such as what Allow is doing while it runs, live with the list of
 * known clients, so the drawing of Allow at work answers to that list too.
 */
export const oauthOwners = {
  "app/account/oauth-authorize": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-screen.tsx",
      "api/oauth_clients.ts",
    ],
  },
  "app/account/oauth-authorize/session-loading": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "app/account/oauth-authorize/desktop": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "app/account/oauth-authorize/desktop/done": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  // The app does not draw outside apps yet. Their words arrive with the module
  // that names an outside client.
  "app/account/oauth-authorize/outside": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-authorize/outside/verified": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-authorize/outside/local": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-authorize/outside/local/done": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-authorize/outside-session-loading": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-authorize/outside-unreadable": {
    region: "panelled",
    pending: "api/outside_clients.ts",
  },
  "app/account/oauth-code": {
    region: "panelled",
    files: ["screens/account/oauth-code-screen.tsx"],
  },
} as const satisfies Record<string, Owner>;
