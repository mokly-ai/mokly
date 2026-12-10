import type { AgentFileDiff } from "../../data/agent-sessions";

/*
 * The events of the reader's finished turn for the log's browser spec: the
 * turn read and edited the home screen, then handed the check of Home in
 * light and dark to a subagent, and changed the screen and a binary image.
 * The API stores the events as the runner gives them.
 */

const createdAt = "2026-12-11T09:00:00Z";

/** The subagent's description, which its thread's line shows. */
export const description = "Check Home in light and dark";

/** The subagent's reply, which its open thread shows after its steps. */
export const subagentReply = "Both views keep the primary button.";

/** One step of the turn's own thread or of the subagent's. */
function tool(
  id: string,
  name: string,
  kind: string,
  target: string,
  thread: string | null,
) {
  return {
    kind: "tool",
    turnId: "t1",
    thread,
    tool: { id, name, kind, target, state: "done" },
  };
}

/** The end of the turn's own thread or of the subagent's. */
function end(thread: string | null, files: Record<string, unknown>[]) {
  return {
    kind: "turn-end",
    turnId: "t1",
    thread,
    state: "finished",
    cause: null,
    durationMs: thread === null ? 126_000 : 40_000,
    files,
    omittedFileCount: 0,
    filesUnavailable: thread !== null,
    error: null,
    endReason: null,
  };
}

/** The reader's message and the finished turn that answered it. */
export function subagentTurn(starter: {
  id: string;
  name: string;
}): Record<string, unknown>[] {
  const fields: Record<string, unknown>[] = [
    {
      kind: "message",
      actor: starter,
      messageId: "m1",
      body: "Make the hero button primary",
    },
    {
      kind: "turn",
      turnId: "t1",
      model: "opus",
      effort: "high",
      messageIds: ["m1"],
    },
    tool("a", "Read", "read", "src/screens/home.tsx", null),
    tool("b", "Edit", "edit", "src/screens/home.tsx", null),
    tool("c", "Agent", "run", "Agent", null),
    {
      kind: "subagent",
      turnId: "t1",
      thread: "s1",
      parentThread: null,
      description,
    },
    tool("d", "mokly_view", "computer", "home · Light", "s1"),
    tool("e", "mokly_view", "computer", "home · Dark", "s1"),
    {
      kind: "reply",
      turnId: "t1",
      thread: "s1",
      messageId: "s1-reply",
      text: subagentReply,
      answers: [],
    },
    end("s1", []),
    {
      kind: "reply",
      turnId: "t1",
      thread: null,
      messageId: "r1",
      text: "Done. The `Get started` button is primary.",
      answers: ["m1"],
    },
    end(null, [
      {
        path: "src/screens/home.tsx",
        previousPath: null,
        change: "modified",
        added: 1,
        removed: 1,
      },
      {
        path: "public/hero.png",
        previousPath: null,
        change: "modified",
        added: 0,
        removed: 0,
      },
    ]),
  ];
  return fields.map((field, index) => ({
    sequence: index + 1,
    createdAt,
    ...field,
  }));
}

/** The added line of the runner's diff of the home screen. */
export const addedLine = '+    <Button tone="primary">Get started</Button>';

/** The runner's diff of the home screen now. */
export const homeDiff: AgentFileDiff = {
  result: "diff",
  path: "src/screens/home.tsx",
  baseBranch: "main",
  binary: false,
  patch: [
    "diff --git a/src/screens/home.tsx b/src/screens/home.tsx",
    "index 3b18e51..a9c2b7d 100644",
    "--- a/src/screens/home.tsx",
    "+++ b/src/screens/home.tsx",
    "@@ -12,4 +12,4 @@ export function Home() {",
    '   <Hero title="Home">',
    '-    <Button tone="secondary">Get started</Button>',
    addedLine,
    "   </Hero>",
    "",
  ].join("\n"),
};
