import { attachedFiles } from "./agent-attachments";
import type { AttachedFile } from "./agent-attachments";

/**
 * The words and the facts of the Send feedback dialog. The application's
 * `viewer/panels/feedback-copy.ts` says the same words.
 */

/** The drawing of the dialog, which the command palette's row leads to. */
export const feedbackPath = "app/viewer/menus/send-feedback";

export const feedbackCopy = {
  /** The palette's row, and the dialog's name. */
  title: "Send feedback",
  /** The words that name the field, which it shows while it is empty. */
  field: "What works, what doesn’t, what’s missing?",
  attach: "Attach files",
  /** The files that the clip takes, beside it. */
  files: "Images, .txt, .md or .zip, up to 7 MB in total",
  /** What covers the dialog while the reader drags files over the window. */
  drop: "Drop files to attach",
  /** The causes of a refused file, in place of its size. */
  wrongType: "Can’t send this type",
  tooLarge: "Over 7 MB in total",
  send: "Send",
  sending: "Sending…",
  sendingHeard: "Sending your feedback",
  retry: "Try again",
  close: "Close",
  /** The cause of a send above the daily limit. */
  limit: (wait: string) =>
    "You’ve sent 30 messages today. Try again in " + wait + ".",
} as const;

/** What Cal writes about the branch list. */
export const feedbackText =
  "The branch list jumps back to the top when I return from a pull request. Could it keep its place? Screenshot and console log attached.";

/** The files that Cal attaches, and one that the dialog refuses. */
export const feedbackFiles = {
  shot: attachedFiles.shot,
  log: { ...attachedFiles.log, name: "console.txt" },
  recording: attachedFiles.recording,
} as const satisfies Record<string, AttachedFile>;
