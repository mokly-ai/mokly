import type { Owner } from "../app-regions";

/**
 * The approval page and the code page of the OAuth sign-in, which the
 * application draws in the milestone that builds them: each drawing names the
 * module that will answer for it. The approval page replaces the connect page
 * for the desktop app too.
 */
export const oauthOwners = {
  "product/account/oauth-authorize": {
    region: "panelled",
    pending: "screens/account/oauth-authorize-screen.tsx",
  },
  "product/account/oauth-authorize/session-loading": {
    region: "panelled",
    pending: "screens/account/oauth-authorize-screen.tsx",
  },
  "product/account/oauth-authorize/desktop": {
    region: "panelled",
    pending: "screens/account/oauth-authorize-screen.tsx",
  },
  "product/account/oauth-authorize/desktop/done": {
    region: "panelled",
    pending: "screens/account/oauth-authorize-screen.tsx",
  },
  "product/account/oauth-code": {
    region: "panelled",
    pending: "screens/account/oauth-code-screen.tsx",
  },
} as const satisfies Record<string, Owner>;
