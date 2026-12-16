import type { Viewport } from "@mokly/mokly";

import { codexChoice } from "../../../fixtures/agent-models";

import { dialogPath, NewBranchDialog } from "./agent-new-branch";

/**
 * The drawings of the New branch dialog in the folder of its drawing at
 * rest: its reads while they run and the Start from list's failed read,
 * Create while its write runs, the start that the workspace's limit of
 * two refuses, and the dialog with a Codex model. Each is one screen component that renders in both viewports.
 */

/** The drawing of the dialog's reads, whose variants open the list. */
const readingPath = dialogPath + "/reading";

/**
 * The dialog right after it opened, while it reads the proposed name and
 * the start branches: the top row is the waiting region, and Create waits
 * disabled. The field and the foot need neither read, so the field holds
 * Cal's message and stays live.
 */
export function AgentNewBranchReadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={readingPath}
      top={{ kind: "reading" }}
      body="waiting"
    />
  );
}

/**
 * The Start from list open while the read of Cal's search runs: the search
 * keeps the focus and the text that he typed, and one placeholder row
 * stands under it. The branch control leads back to the dialog at rest.
 */
export function AgentNewBranchSearchScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={readingPath + "/search"}
      top={{ kind: "search", control: dialogPath }}
      body="ready"
    />
  );
}

/**
 * The Start from list after its read failed: the branch control says Start
 * from alone, the cause stands in the list's header region, and Try again
 * is the list's one row, active while the search keeps the focus. Create
 * waits disabled until a start branch is known.
 */
export function AgentNewBranchFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={readingPath + "/failed"}
      top={{ kind: "failed" }}
      body="waiting"
    />
  );
}

/**
 * Create while its write runs: it keeps its place with Creating… and the
 * busy spinner, and the field keeps the message, disabled.
 */
export function AgentNewBranchCreatingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath + "/creating"}
      top={{ kind: "ready", open: false }}
      body="creating"
    />
  );
}

/**
 * The start that the workspace's limit of two refused while two branches
 * run turns: the rows of the running branches, then the cause directly
 * above the field, which keeps the message, Create reading Try again, and
 * Details beneath the foot.
 */
export function AgentNewBranchLimitScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath + "/limit"}
      top={{ kind: "ready", open: false }}
      body="limit"
    />
  );
}

/**
 * The dialog after Cal picked GPT-6.2 Sol at High in its model menu: the
 * new branch's first session takes Codex, the agent of that model, so the
 * field is named Message Codex, and the face shows the model.
 */
// status: "ahead" (agent sessions, Codex)
export function AgentNewBranchCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath + "/codex"}
      top={{ kind: "ready", open: false }}
      body="ready"
      choice={codexChoice}
    />
  );
}
