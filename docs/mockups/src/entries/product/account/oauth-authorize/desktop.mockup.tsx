import { defineScreen } from "@mokly/mokly";

import {
  OAuthAuthorizeDesktopDoneScreen,
  OAuthAuthorizeDesktopScreen,
} from "../../../../screens/product/account/oauth-authorize-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OAuthAuthorizeDesktopScreen,
  done: OAuthAuthorizeDesktopDoneScreen,
};

export default defineScreen({
  title: "Sign in to the Mokly app",
  description:
    "The approval page for the client `mokly-desktop`, which the desktop app's Continue in browser opens in place of the connect page: the browser's account and everything the reader can do in Mokly, because the desktop app is the whole product. Allow issues the code and opens the app, and Cancel returns `access_denied` to the app, which shows its entry again, so both carry the external glyph. Its write, its refusal and its invalid request draw as the CLI's do. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account-desktop.md",
    "docs/protocol/cloud/desktop-app.md",
    "docs/protocol/cloud/product-copy.md",
  ],
  tags: ["product", "folio", "account", "desktop", "default"],
  useCasePaths: ["flows/product-desktop-sign-in"],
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
      title: "Sign in to the Mokly app · Done",
      description:
        "The code handed to the app: Continue in the Mokly app, with Open Mokly alone, which opens the app again. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "desktop", "done"],
      useCasePaths: ["flows/product-desktop-sign-in"],
      props: { state: "done" },
    },
  ],
});
