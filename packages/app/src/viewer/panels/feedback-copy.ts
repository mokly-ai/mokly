/**
 * The words of the Send feedback dialog, as `feedback.md` gives them. The
 * catalogue's drawings draw the same words from
 * `docs/mockups/src/fixtures/feedback.ts`, and the label comparison reads
 * them here, so each one is a whole literal.
 */
export const feedbackCopy = {
  /** The palette's row, and the dialog's name. */
  title: "Send feedback",
  /** The words that name the field, which it shows while it is empty. */
  field: "What works, what doesn’t, what’s missing?",
  attach: "Attach files",
  /** The files that the clip takes, beside it. */
  files: "Images, .txt, .md or .zip, up to 7 MB in total",
  /** The list of the files over the field. */
  list: "Attachments",
  remove: (name: string) => `Remove ${name}`,
  /** What covers the dialog while the reader drags files over the window. */
  drop: "Drop files to attach",
  /** The causes of a refused file, in place of its size. */
  wrongType: "Can’t send this type",
  empty: "Empty file",
  unreadable: "Couldn’t read this file",
  tooLarge: "Over 7 MB in total",
  tooMany: "More than 20 files",
  send: "Send",
  sending: "Sending…",
  sendingHeard: "Sending your feedback",
  retry: "Try again",
  /** What the reader hears of a send after the dialog closed. */
  sent: "Feedback sent",
  notSent: "Your feedback wasn’t sent",
  /** The causes over the field. */
  tooLong: "Keep the message to 10,000 characters.",
  limit: (wait: string) =>
    `You’ve sent 30 messages today. Try again in ${wait}.`,
  hours: (count: number) => (count === 1 ? "1 hour" : `${count} hours`),
  minutes: (count: number) => (count === 1 ? "1 minute" : `${count} minutes`),
} as const;
