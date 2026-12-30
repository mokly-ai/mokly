import type { ReactElement } from "react";

import type { Viewport } from "@mokly/mokly";

import { attachedPrompt } from "../../../fixtures/agent-attachments";
import { contextPrompt } from "../../../fixtures/agent-context";
import { newThreadPath } from "../../../fixtures/threads";

import { composerDrafts } from "./agent-attachment-chips";
import type { ComposerDraft } from "./agent-attachment-chips";
import { NewThreadBox, newThreadFilesPath } from "./new-thread-box";

/**
 * The drawings of the New thread box with attachments over its message, in
 * the states of the Agent tab's composer, and with the context of the part
 * that Cal selected. The files and the context go with the first message.
 * Create thread waits disabled as Send does.
 */

/** The title of the thread that these drawings type. */
const title = "Hero button in dark";

/** One drawing of the box with the attachments of `draft`. */
function boxWith(
  draft: ComposerDraft,
): (props: { viewport: Viewport }) => ReactElement {
  return function NewThreadDrawing({ viewport }: { viewport: Viewport }) {
    return (
      <NewThreadBox
        viewport={viewport}
        screen={
          draft === "picked"
            ? newThreadFilesPath
            : newThreadFilesPath + "/" + draft
        }
        title={title}
        message={draft === "no-text" ? "" : attachedPrompt}
        attachments={composerDrafts[draft]}
      />
    );
  };
}

export const NewThreadFilesScreen = boxWith("picked");
export const NewThreadUploadingScreen = boxWith("uploading");
export const NewThreadUploadFailedScreen = boxWith("failed");
export const NewThreadTooLargeScreen = boxWith("too-large");
export const NewThreadNoTextScreen = boxWith("no-text");
export const NewThreadPasteScreen = boxWith("paste");
export const NewThreadDropScreen = boxWith("drop");

/** Cal opened the box from Home with the hero's button selected. */
export function NewThreadContextScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/context"}
      title="Softer hero button"
      message={contextPrompt}
      attachments={{ context: { context: "element" } }}
    />
  );
}
