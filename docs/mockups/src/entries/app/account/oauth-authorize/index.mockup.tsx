import { defineScreen } from "@mokly/mokly";

import {
  OAuthAuthorizeEmptyScreen,
  OAuthAuthorizeErrorScreen,
  OAuthAuthorizeLoadingScreen,
  OAuthAuthorizeScreen,
} from "../../../../screens/product/account/oauth-authorize-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OAuthAuthorizeScreen,
  empty: OAuthAuthorizeEmptyScreen,
  loading: OAuthAuthorizeLoadingScreen,
  error: OAuthAuthorizeErrorScreen,
};

export default defineScreen({
  title: "Sign in to the Mokly CLI",
  description:
    "The approval page in the browser, `/oauth/authorize`, for the client `mokly-cli` that `mokly login` opens: the browser's account, the client and what it asks for, area by area, then Allow, which issues the code, Use another account and a quiet Cancel, which returns `access_denied` to the CLI. The page issues no code before Allow. It shows no device label, because a client chooses its own. After Allow or Cancel, the CLI's loopback listener answers with a page of its own, which this catalogue does not draw. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-copy.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "oauth", "default"],
  useCasePaths: ["app/flows/cli-login"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Sign in to the Mokly CLI · Empty",
      description:
        "A request from an unknown client, or with a redirect that the client does not own: This link isn’t valid, with the way to start again and no action. Its line, Start again from the app that sent you here., holds for every client, the Mokly CLI, the Mokly app and an outside app alike. Every other request error goes back to the client's redirect, so the page shows this state only when it has no redirect to answer. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Sign in to the Mokly CLI · Loading",
      description:
        "The authorization in flight: Allow keeps its place, busy with Allowing… and the busy spinner, and refuses a second press, screen readers hear Allowing the Mokly CLI, and nothing is inserted beside it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Sign in to the Mokly CLI · Error",
      description:
        "The authorization refused, reported beside its control, which becomes Try again, with the reference beneath. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "error"],
      props: { state: "error" },
    },
  ],
});
