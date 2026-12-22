import type { ColorScheme } from "@mokly/mokly";

import type { ChangedFile } from "./agent-files";
import type { FinishedTurnFacts } from "./agent-session";

/**
 * Mockup-only facts of the attachments of Cal's messages, and their words.
 * Cal attaches a screenshot of the hero in dark and the browser's console
 * log to a later message on his agent branch, and Claude reads both. Never
 * import the facts into the app.
 */

/** The words of the attachments, in the composer, the log and the dialog. */
export const attachmentCopy = {
  /** The name of each list of chips. */
  list: "Attachments",
  remove: (name: string) => "Remove " + name,
  retry: (name: string) => "Upload " + name + " again",
  /** The name of an upload's ring. */
  uploading: "Uploading",
  /** The cause of a failed upload, after which Try again can pass. */
  failed: "Upload failed",
  /** The cause of a file that the composer refused before the upload. */
  tooLarge: "Larger than 64 MB",
  /** What covers the composer while the reader drags files over it. */
  drop: "Drop files to attach",
  /** The larger view's Close. */
  close: "Close",
} as const;

/** The kind of a file, which decides its glyph where it has no thumbnail. */
export type AttachmentKind = "picture" | "text" | "file";

/** One attached file. */
export interface AttachedFile {
  key: string;
  name: string;
  /** Its size, as the chip writes it. */
  size: string;
  kind: AttachmentKind;
  /** The scheme of the screenshot of the hero that a picture file holds. */
  picture?: ColorScheme;
}

/**
 * The files of the drawings: the screenshot of the hero in dark and the
 * console log that Cal attaches with the clip, a screen recording above the
 * size limit, and what a long paste of text and a paste of a screenshot
 * become, by the paste rule's names. Each picture file holds a screenshot
 * of the hero, in dark and in light.
 */
export const attachedFiles = {
  shot: {
    key: "shot",
    name: "hero-dark.png",
    size: "184 KB",
    kind: "picture",
    picture: "dark",
  },
  log: { key: "log", name: "console.log", size: "12 KB", kind: "text" },
  recording: {
    key: "recording",
    name: "hero-recording.mov",
    size: "212 MB",
    kind: "file",
  },
  pastedText: {
    key: "pasted-text",
    name: "Pasted text.txt",
    size: "6 KB",
    kind: "text",
  },
  pastedImage: {
    key: "pasted-image",
    name: "Pasted image.png",
    size: "296 KB",
    kind: "picture",
    picture: "light",
  },
} as const satisfies Record<string, AttachedFile>;

/** The message that Cal sends with the screenshot and the console log. */
export const attachedPrompt =
  "In dark, make the hero button match this screenshot. The log has the warning that I see.";

/** The long text that Cal pasted, which became `Pasted text.txt`. */
export const pastedPrompt = "Fix the warning in this trace";

/** What Cal sent while the first turn ran, before he pressed Stop. */
export const droppedPrompt = "Use the colours of this screenshot";

/** The hero's style for dark, which the turn of the attached message changed. */
const heroFile = {
  name: "hero.css",
  path: "src/styles/hero.css",
  lines: [
    ["same", '.hero-action[data-scheme="dark"] {'],
    ["del", "-  background: var(--accent-solid);"],
    ["add", "+  background: var(--surface-raised);"],
    ["same", "}"],
  ],
} as const satisfies ChangedFile;

/** The turn that took the message with the screenshot and the log. */
export const attachedTurn = {
  prompt: attachedPrompt,
  steps: [
    { kind: "read", verb: "Read", target: "hero-dark.png" },
    { kind: "read", verb: "Read", target: "console.log" },
    { kind: "edit", verb: "Edited", target: "src/styles/hero.css" },
    { kind: "run", verb: "Ran", target: "git push" },
  ],
  reply:
    "Done. The hero button uses the raised surface in dark, as in your screenshot, and the warning in the log is gone.",
  points: [],
  time: "52s",
  files: [heroFile],
} as const satisfies FinishedTurnFacts;
