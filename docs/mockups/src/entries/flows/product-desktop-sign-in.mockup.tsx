import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Sign in to the desktop app",
  description:
    "Cal signs the Mokly app in through the browser, where he is already signed in, by allowing the app on the approval page.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account-desktop.md",
    "docs/protocol/cloud/desktop-app.md",
    "docs/protocol/cloud/auth-callbacks.md",
  ],
  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "product/account/sign-in/desktop",
      title: "Continue in browser",
    },
    {
      screenPath: "product/account/sign-in/desktop/waiting",
      title: "Check the browser",
      description:
        "The window waits while the approval page is open in the browser, and Open browser again opens it again.",
    },
    {
      screenPath: "product/account/oauth-authorize/desktop",
      title: "Allow the Mokly app",
      description:
        "The browser names Cal's account and everything the app may do. Allow issues the code and opens the app.",
    },
    {
      screenPath: "product/account/oauth-authorize/desktop/done",
      title: "Return to the app",
    },
    {
      screenPath: "product/account/callback",
      title: "Finish signing in",
      description:
        "The window's landing exchanges the code for the app's sign-in.",
    },
  ],
});
