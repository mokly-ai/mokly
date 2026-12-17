import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Sign in to the CLI",
  description:
    "Cal creates a project that publishes with the CLI, then signs the CLI in with npx mokly login, which opens the approval page in his browser.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/mokly-upload.md",
    "docs/protocol/cloud/product-copy.md",
  ],
  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "product/account/project-created/empty",
      title: "Create the project",
      description:
        "The new project leads with Open project, the setup prompt for a coding agent follows it, and the CI setup guide sits beneath the body. To publish from his own computer, Cal runs npx mokly login in his terminal.",
    },
    {
      screenPath: "product/account/oauth-authorize",
      title: "Allow the Mokly CLI",
      description:
        "npx mokly login opens the approval page: Cal's account and what the CLI asks for. After Allow, the CLI's own page in the browser sends Cal back to the terminal, where npx mokly publish publishes the project.",
    },
    {
      screenPath: "product/account/oauth-code",
      title: "Paste the code on another computer",
      description:
        "A CLI without a browser, such as one on a server, sends the approval page on to the code page, and Cal pastes the code into that terminal.",
    },
  ],
});
