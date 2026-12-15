import type { Owner } from "../app-regions";

/**
 * The approval page and the code page of the OAuth sign-in. The approval page
 * replaces the connect page for the desktop app too. Its words for each known
 * client, such as what Allow is doing while it runs, live with the list of
 * known clients, so the drawing of Allow at work answers to that list too.
 */
export const oauthOwners = {
  "product/account/oauth-authorize": {
    region: "panelled",
    files: [
      "screens/account/oauth-authorize-screen.tsx",
      "api/oauth_clients.ts",
    ],
  },
  "product/account/oauth-authorize/session-loading": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "product/account/oauth-authorize/desktop": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "product/account/oauth-authorize/desktop/done": {
    region: "panelled",
    files: ["screens/account/oauth-authorize-screen.tsx"],
  },
  "product/account/oauth-code": {
    region: "panelled",
    files: ["screens/account/oauth-code-screen.tsx"],
  },
} as const satisfies Record<string, Owner>;
