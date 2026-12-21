import type { AgentReplyBlock } from "@mokly/ui/agent-log";

/**
 * Mockup-only facts of a question that Cal asks after his first turn, which
 * Claude answers in Markdown with no tool call and no change: a heading, a
 * strong lead line, points with names in code type, numbered steps, a table
 * and a code block. The log draws each mark rather than its text. Never
 * import these into the app.
 */
export const markdownTurn = {
  prompt: "What did you change, and how do I check it?",
  reply: [
    { kind: "heading", level: 2, parts: ["What changed"] },
    {
      kind: "paragraph",
      parts: [
        { strong: ["The hero’s button"] },
        "\nTwo edits make Get started primary:",
      ],
    },
    {
      kind: "list",
      items: [
        [
          { code: "home.tsx" },
          ": the button’s tone is ",
          { strong: ["primary"] },
          ".",
        ],
        [{ code: ".hero-action" }, ": its width is 160 px."],
      ],
    },
    { kind: "heading", level: 3, parts: ["How to check it"] },
    {
      kind: "list",
      start: 1,
      items: [
        ["Open ", { emphasis: ["Home"] }, " on the stage."],
        ["Compare it in light and dark."],
      ],
    },
    {
      kind: "table",
      align: ["left", "right"],
      head: [["File"], ["Lines"]],
      rows: [
        [[{ code: "home.tsx" }], ["+3 −1"]],
        [[{ code: "hero.css" }], ["+1 −1"]],
      ],
    },
    { kind: "code", text: "npm run mockups:check", language: "sh" },
  ],
  time: "9s",
} as const satisfies {
  prompt: string;
  reply: readonly AgentReplyBlock[];
  time: string;
};
