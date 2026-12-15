import { createElement } from "react";

import type { Place } from "./write-failure-places";

/** An approval page request from the Mokly CLI, as `mokly login` opens it. */
const cliRequest =
  "?response_type=code&client_id=mokly-cli" +
  "&redirect_uri=http%3A%2F%2F127.0.0.1%3A41926%2Fcallback" +
  "&scope=projects%3Aread+publications%3Aread+publish&state=xyz" +
  "&code_challenge=_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs" +
  "&code_challenge_method=S256";

/** The retry controls of the desktop and CLI approval pages. */
export const approvalPlaces: readonly Place[] = [
  {
    name: "Desktop OAuth approval page: Allow and Use another account",
    screen: async () => {
      const { OAuthAuthorizeScreen } =
        await import("../screens/account/oauth-authorize-screen");
      const search = cliRequest
        .replace("mokly-cli", "mokly-desktop")
        .replace(
          "http%3A%2F%2F127.0.0.1%3A41926%2Fcallback",
          encodeURIComponent("mokly://auth/desktop/callback"),
        );
      return createElement(OAuthAuthorizeScreen, { search });
    },
    controls: { allow: "Try again", "use-another-account": "Try again" },
  },

  {
    name: "OAuth approval page: Allow and Use another account",
    screen: async () => {
      const { OAuthAuthorizeScreen } =
        await import("../screens/account/oauth-authorize-screen");
      return createElement(OAuthAuthorizeScreen, { search: cliRequest });
    },
    controls: { allow: "Try again", "use-another-account": "Try again" },
  },
];
