import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Change a screen with the agent",
  description:
    "Cal reads his branch, presses the + beside the branch selector, and asks Claude in the New branch dialog to make the hero’s button primary. The message makes a new branch and starts its sandbox, and the stage shows the branch's live screens as Claude edits them. A later message attaches a screenshot.",

  relatedDocs: [
    "docs/protocol/cloud/agent-sessions.md",
    "docs/protocol/cloud/viewer-chrome-agent.md",
    "docs/protocol/cloud/product-mockups.md",
  ],
  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "product/viewer/standalone",
      title: "Read the branch",
      description:
        "The + joined to the branch selector opens the New branch dialog, and the right panel lists the Agent tab after Browse, Inspect and Changes.",
    },
    {
      screenPath: "product/viewer/standalone/agent/new-branch",
      title: "Write the first message",
      description:
        "The dialog starts from the shown branch and names the new branch. Create sends the message.",
    },
    {
      screenPath: "product/viewer/standalone/agent/loading",
      title: "Start the sandbox",
      description:
        "The Agent tab shows the start's steps, and the stage keeps the start branch's screens until the live screens start.",
    },
    {
      screenPath: "product/viewer/standalone/agent/working",
      title: "Watch the turn",
      description:
        "Claude edits the files, and a message now steers the turn. The stage shows the live screens.",
    },
    {
      screenPath: "product/viewer/standalone/agent",
      title: "Read the result",
      description:
        "The log shows the reply and a chip for each changed file, the stage shows the changed screen, and Open pull request is ready.",
    },
    {
      screenPath: "product/viewer/standalone/agent/attachments",
      title: "Attach a screenshot",
      description:
        "The clip gives a screenshot of the hero in dark and the console log. Each file uploads at once and shows as a chip over the next message.",
    },
    {
      screenPath: "product/viewer/standalone/agent/attached",
      title: "Read the next result",
      description:
        "The chips stay under the sent message, and the screenshot opens larger. Claude read both files and pushed a second commit.",
    },
  ],
});
