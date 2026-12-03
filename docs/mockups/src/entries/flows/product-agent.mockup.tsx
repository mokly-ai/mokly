import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Change a screen with the agent",
  description:
    "Cal opens the Agent tab from the bar, starts a session on his branch, and asks Claude to make the hero’s button primary.",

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
        "Agent leads the bar's end, and the right panel lists the Agent tab after Inspect and Changes.",
    },
    {
      screenPath: "product/viewer/standalone/agent/empty",
      title: "Open the Agent tab",
      description:
        "Agent opens the right panel on the Agent tab, or its sheet on a phone. No session is open on the branch yet.",
    },
    {
      screenPath: "product/viewer/standalone/agent/ready",
      title: "Start a session",
      description:
        "The session starts at the commit on screen, and its screens take the stage.",
    },
    {
      screenPath: "product/viewer/standalone/agent/working",
      title: "Ask for a change",
      description:
        "Claude edits the files and streams its reply. A message now steers the turn.",
    },
    {
      screenPath: "product/viewer/standalone/agent",
      title: "Read the result",
      description:
        "The log shows a diff for each changed file, the stage shows the changed screen, and Publish is ready.",
    },
  ],
});
