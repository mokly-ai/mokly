import { defineScreen } from "@mokly/mokly";

import {
  OAuthAuthorizeOutsideErrorScreen,
  OAuthAuthorizeOutsideLoadingScreen,
  OAuthAuthorizeOutsideLocalScreen,
  OAuthAuthorizeOutsideScreen,
  OAuthAuthorizeOutsideVerifiedScreen,
} from "../../../../screens/product/account/oauth-authorize-outside";

/** The named screen component that each state draws. */
const screens = {
  default: OAuthAuthorizeOutsideScreen,
  loading: OAuthAuthorizeOutsideLoadingScreen,
  error: OAuthAuthorizeOutsideErrorScreen,
  verified: OAuthAuthorizeOutsideVerifiedScreen,
  local: OAuthAuthorizeOutsideLocalScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-account.md",
  "docs/protocol/cloud/oauth-pages.md",
  "docs/protocol/cloud/product-copy.md",
];

export default defineScreen({
  title: "Connect an outside app",
  description:
    "The approval page, `/oauth/authorize`, for an app outside Mokly that connects to the MCP endpoint, here Capy, which Mokly has not checked: Connect Capy, the browser's account, then the ruled facts App, the name that the app gave with a Not verified badge, because that name proves nothing, Sends access to, the domain of the app's redirect, and Access, the two reads that an outside app always holds. Allow, Use another account and a quiet Cancel follow, with no notice and no checkbox. Allow and Cancel answer the app's own redirect, which the catalogue does not draw. An unknown app or a redirect that is not the app's draws the page's invalid state, the Empty variant of Sign in to the Mokly CLI. Static controls depict the documented action; no live writes occur.",
  relatedDocs,
  tags: ["product", "folio", "account", "oauth", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "loading", "error", "verified", "local"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Connect an outside app · Loading",
      description:
        "The authorization in flight: Allow keeps its place, busy with Allowing… and the busy spinner, and refuses a second press, screen readers hear Allowing Capy, and nothing is inserted beside it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Connect an outside app · Error",
      description:
        "The authorization refused, reported beside its control, which becomes Try again, with the reference beneath. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "error"],
      props: { state: "error" },
    },
    {
      slug: "verified",
      title: "Connect an outside app · Verified",
      description:
        "An app that Mokly has checked, Claude: Connect Claude already holds its name, so the facts leave out App and start at Sends access to, claude.ai, with no badge. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "verified"],
      props: { state: "verified" },
    },
    {
      slug: "local",
      title: "Connect an outside app · On this computer",
      description:
        "An app on the reader's computer, Cursor, whose redirect is a loopback address or a custom scheme with no domain: App carries the Not verified badge, which a local app always carries, because any program on the computer can use that redirect, and Sends access to reads An app on this computer. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "local"],
      props: { state: "local" },
    },
  ],
});
