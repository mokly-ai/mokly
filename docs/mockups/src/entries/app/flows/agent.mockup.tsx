import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Change a screen with the agent",
  description:
    "Cal reads his branch, presses the + beside the branch selector, and asks Claude in the New branch dialog to make the hero’s button primary. The message makes a new branch and starts its sandbox, and the stage shows the branch's live screens as Claude edits them. A later message attaches a screenshot, and the next one goes with the button that Cal selected on the canvas.",

  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "app/viewer/branch",
      title: "Read the branch",
      description:
        "The + joined to the branch selector opens the New branch dialog, and the right panel lists the Agent tab after Browse, Inspect and Comments.",
    },
    {
      screenPath: "app/viewer/branch/agent/new-branch",
      title: "Write the first message",
      description:
        "The dialog starts from the shown branch and names the new branch. Create sends the message.",
    },
    {
      screenPath: "app/viewer/branch/agent/loading",
      title: "Start the sandbox",
      description:
        "The Agent tab shows the message and Working, and the stage keeps the start branch's screens until the live screens start.",
    },
    {
      screenPath: "app/viewer/branch/agent/working",
      title: "Watch the turn",
      description:
        "Claude edits the files, and a message now steers the turn. The stage shows the live screens.",
    },
    {
      screenPath: "app/viewer/branch/agent",
      title: "Read the result",
      description:
        "The log shows the reply and a chip for each changed file, the stage shows the changed screen, and Open pull request is ready.",
    },
    {
      screenPath: "app/viewer/branch/agent/attachments",
      title: "Attach a screenshot",
      description:
        "The clip gives a screenshot of the hero in dark and the console log. Each file uploads at once and shows as a chip over the next message.",
    },
    {
      screenPath: "app/viewer/branch/agent/attached",
      title: "Read the next result",
      description:
        "The chips stay under the sent message, and the screenshot opens larger. Claude read both files and pushed a second commit.",
    },
    {
      screenPath: "app/viewer/branch/agent/context",
      title: "Select a part",
      description:
        "Cal selects the hero's Get started button on the canvas. Its chip stands first over the message, with Remove.",
    },
    {
      screenPath: "app/viewer/branch/agent/context/sent",
      title: "Send with the context",
      description:
        "The chip stays under the sent message, and Claude changes the selected button.",
    },
  ],
});
