import { defineScreen } from "@mokly/mokly";

import {
  OAuthCodeEmptyScreen,
  OAuthCodeErrorScreen,
  OAuthCodeLoadingScreen,
  OAuthCodeScreen,
} from "../../../screens/product/account/oauth-code-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OAuthCodeScreen,
  empty: OAuthCodeEmptyScreen,
  loading: OAuthCodeLoadingScreen,
  error: OAuthCodeErrorScreen,
};

export default defineScreen({
  title: "Paste this code",
  description:
    "The code page in the browser, `/oauth/code`, where the approval page sends a CLI that has no browser, such as `mokly login --no-browser` on another computer: the one-use code to paste into the waiting terminal, and Copy code. The code arrives in the address, so the page reads nothing and its header names nobody. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-copy.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "oauth", "default"],
  useCasePaths: ["flows/product-cli-login"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty", "loading", "error"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Paste this code · Empty",
      description:
        "An address without a code: This link isn’t valid, with the way to start again and no action. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Paste this code · Loading",
      description:
        "The page reads nothing, because the code arrives in its address, so this repeats its canonical drawing. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Paste this code · Copy refused",
      description:
        "A browser that would not take the code on the clipboard: the code stays on screen, Copy code keeps its label, and no reference is shown, because nothing was sent. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "oauth", "error"],
      props: { state: "error" },
    },
  ],
});
