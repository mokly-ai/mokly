import type { Viewport } from "@mokly/mokly";

import { contextPrompt } from "../../../fixtures/agent-context";
import { turn } from "../../../fixtures/agent-session";

import { composerDrafts } from "./agent-attachment-chips";
import type { ComposerDraft } from "./agent-attachment-chips";
import {
  dialogAttachmentsPath,
  dialogPath,
  NewBranchDialog,
} from "./agent-new-branch";

/**
 * The drawings of the New branch dialog with attachments over Cal's first
 * message, in the states of the Agent tab's composer: the files that the
 * clip picked, an upload that runs, a failed upload, a file above the size
 * limit, chips under a blank field, a long paste and a pasted screenshot,
 * and files dragged over the field and the foot. Create waits disabled as
 * Send does. Each is one screen component that renders in both viewports.
 */

/** The drawing of each state, in the folder of the files that were picked. */
function draftPath(draft: ComposerDraft): string {
  return draft === "picked"
    ? dialogAttachmentsPath
    : dialogAttachmentsPath + "/" + draft;
}

/** The dialog at rest, with the message and the attachments of `draft`. */
function DialogDrawing({
  viewport,
  draft,
}: {
  viewport: Viewport;
  draft: ComposerDraft;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={draftPath(draft)}
      top={{ kind: "ready", open: false }}
      body="ready"
      draft={{
        value: draft === "no-text" ? "" : turn.prompt,
        attachments: composerDrafts[draft],
      }}
    />
  );
}

/** The screenshot and the console log that the clip picked, uploaded. */
export function AgentNewBranchAttachmentsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="picked" />;
}

/** The log while it uploads, and Create waits. */
export function AgentNewBranchUploadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="uploading" />;
}

/** The log's upload failed, with Try again and Remove, and Create waits. */
export function AgentNewBranchUploadFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="failed" />;
}

/** A recording above the size limit, with Remove only, and Create waits. */
export function AgentNewBranchTooLargeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="too-large" />;
}

/** Both files uploaded over a blank field: Create stays disabled. */
export function AgentNewBranchNoTextScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="no-text" />;
}

/** A long paste of text and a pasted screenshot, as their two files. */
export function AgentNewBranchPasteScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <DialogDrawing viewport={viewport} draft="paste" />;
}

/** Cal drags files over the dialog's field: the drop zone covers it. */
export function AgentNewBranchDropScreen({ viewport }: { viewport: Viewport }) {
  return <DialogDrawing viewport={viewport} draft="drop" />;
}

/**
 * Cal opened the dialog from Home with the hero action selected: the chip of
 * that context stands over his first message, and goes with it to the new
 * branch.
 */
export function AgentNewBranchContextScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath + "/context"}
      top={{ kind: "ready", open: false }}
      body="ready"
      draft={{
        value: contextPrompt,
        attachments: { context: { context: "element" } },
      }}
    />
  );
}
