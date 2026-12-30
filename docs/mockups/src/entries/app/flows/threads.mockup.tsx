import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Start and keep a thread",
  description:
    "Cal starts a piece of work with a title and a first message, opens another thread's menu, and finds a branch that is no thread yet.",
  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "app/viewer/threads",
      title: "Read the threads",
      description:
        "The project's threads stand over the catalogue. The + adds one.",
    },
    {
      screenPath: "app/viewer/threads/new",
      title: "Write the title and the message",
      description: "One of the two is enough. The thread starts from main.",
    },
    {
      screenPath: "app/viewer/threads/starting",
      title: "Start the thread",
      description:
        "The thread has its branch at once, and Claude starts on the message.",
    },
    {
      screenPath: "app/viewer/threads/menu",
      title: "Change a thread",
      description:
        "A thread's menu renames it, moves it to another branch, or archives it.",
    },
    {
      screenPath: "app/viewer/menus/command-palette/threads",
      title: "Find a branch",
      description:
        "The palette lists the threads, then each branch and pull request that is no thread. Opening one adds it.",
    },
  ],
});
