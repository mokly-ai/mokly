import type { Viewport } from "@mokly/mokly";

import {
  attachedPrompt,
  pastedPrompt,
} from "../../../fixtures/agent-attachments";

import { composerDrafts } from "./agent-attachment-chips";
import type { ComposerDraft } from "./agent-attachment-chips";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of the Agent tab's composer with attachments, on Cal's agent
 * branch after his first turn, as the canonical drawing shows it: the files
 * that the clip picked, an upload that runs, a failed upload, a file above
 * the size limit, chips under a blank field, a long paste and a pasted
 * screenshot, and files dragged over the composer. Each is one screen
 * component that renders in both viewports. `agent-attached-screens.tsx`
 * draws the chips of a sent message in the log.
 */

/** The drawing of the files that the canonical drawing's clip picked. */
export const attachmentsPath = agentPath + "/attachments";

/** The message in the field of each drawing. */
const values = {
  picked: attachedPrompt,
  uploading: attachedPrompt,
  failed: attachedPrompt,
  "too-large": attachedPrompt,
  "no-text": "",
  paste: pastedPrompt,
  drop: attachedPrompt,
} as const satisfies Record<ComposerDraft, string>;

/** The drawing of each state, in the folder of the files that were picked. */
function draftPath(draft: ComposerDraft): string {
  return draft === "picked" ? attachmentsPath : attachmentsPath + "/" + draft;
}

/**
 * Cal's branch after his first turn, with the composer that holds the
 * message and the attachments of `draft`, over the live screens.
 */
function ComposerDrawing({
  viewport,
  draft,
}: {
  viewport: Viewport;
  draft: ComposerDraft;
}) {
  const screen = draftPath(draft);
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{
            kind: "composer",
            composer: {
              value: values[draft],
              attachments: composerDrafts[draft],
            },
          }}
        />
      }
    />
  );
}

/**
 * The screenshot and the console log that Cal picked with the clip, uploaded,
 * over his message. Send is ready.
 */
export function AgentAttachmentsScreen({ viewport }: { viewport: Viewport }) {
  return <ComposerDrawing viewport={viewport} draft="picked" />;
}

/** The log while it uploads: its ring shows the progress, and Send waits. */
export function AgentAttachmentsUploadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="uploading" />;
}

/**
 * The log's upload failed: its chip gives the cause with Try again and
 * Remove, and holds Send.
 */
export function AgentAttachmentsFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="failed" />;
}

/**
 * A recording above the size limit: the composer refused it before the
 * upload, and its chip says why, with Remove only. It holds Send.
 */
export function AgentAttachmentsTooLargeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="too-large" />;
}

/** Both files uploaded over a blank field: Send stays disabled. */
export function AgentAttachmentsNoTextScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="no-text" />;
}

/**
 * A long paste of text became `Pasted text.txt`, and a pasted screenshot
 * `Pasted image.png`, over the words that Cal typed.
 */
export function AgentAttachmentsPasteScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="paste" />;
}

/** Cal drags files over the composer: the drop zone covers it. */
export function AgentAttachmentsDropScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ComposerDrawing viewport={viewport} draft="drop" />;
}
