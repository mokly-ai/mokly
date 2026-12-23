import { defineScreen } from "@mokly/mokly";

import {
  OAuthAuthorizeOutsideLocalDoneScreen,
  OAuthAuthorizeOutsideLocalScreen,
} from "../../../../../screens/product/account/oauth-authorize-outside-screens";

/** The named screen component that each state draws. */
const screens = {
  default: OAuthAuthorizeOutsideLocalScreen,
  done: OAuthAuthorizeOutsideLocalDoneScreen,
};

export default defineScreen({
  title: "Connect an outside app · On this computer",
  description:
    "The approval page for an app on the reader's computer, Cursor, whose redirect is the custom scheme `cursor://`, which has no domain: App carries the Not verified badge, which a local app always carries, because any program on the computer can use that redirect, and Sends access to reads An app on this computer. The custom scheme hands the answer to the app and leaves the browser, so Allow and Cancel carry the external glyph, as the Mokly app's do. An app whose redirect is a loopback address answers in the browser, so it carries no glyph and draws no done state. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/oauth-pages.md",
    "docs/protocol/cloud/product-copy.md",
  ],
  tags: ["product", "folio", "account", "oauth", "local"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "done"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "done",
      title: "Connect an outside app · On this computer · Done",
      description:
        "The page that the browser keeps once Allow has opened Cursor: Continue in Cursor, with no line and nothing to press, and the reader in the header. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "done"],
      props: { state: "done" },
    },
  ],
});
