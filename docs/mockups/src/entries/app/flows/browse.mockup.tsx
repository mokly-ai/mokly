import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Read a publication and share it",
  description:
    "Cal moves from the branch he is reading into a pull request, looks at the earlier commits, and copies the link.",

  tags: ["product", "folio"],
  steps: [
    { screenPath: "app/viewer/branch", title: "Read the branch" },
    {
      screenPath: "app/viewer/menus/switcher",
      title: "Choose another reference",
      description:
        "Branches come first with the default at the top, then pull requests; every row carries its publication state.",
    },
    {
      screenPath: "app/viewer/pull-request",
      title: "Open the pull request",
    },
    {
      screenPath: "app/viewer/menus/command-palette/history",
      title: "Look at the earlier commits",
      description:
        "History lists the branch's commits by day; each opens the branch at its commit without moving the branch.",
    },
    { screenPath: "app/viewer/menus/share", title: "Copy the link" },
  ],
});
