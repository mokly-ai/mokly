/**
 * The words of the comments panel, its pins and the Comments control, as
 * the drawings say them. The app will write the same words, so the panel's
 * app-parity owner reads them when the panel ships.
 */
export const commentCopy = {
  /** The bar's control, the panel's title and the thread's way back. */
  title: "Comments",
  close: "Close comments",
  /** The filter of the list, which the registered Segmented draws. */
  filter: "Show",
  open: "Open",
  resolved: "Resolved",
  /** The list's wait, its empty state and its failed read. */
  reading: "Reading comments",
  empty: "No comments yet",
  emptyResolved: "No resolved comments",
  readFailed: "Comments couldn’t load",
  retry: "Try again",
  /** The thread's actions. */
  resolve: "Resolve",
  reopen: "Reopen",
  reply: "Reply",
  edit: "Edit",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  /** The composer of a new thread and its write. */
  comment: "Comment",
  commentField: "Comment on this screen",
  partField: "Add a comment",
  replyField: "Reply",
  editField: "Edit comment",
  /** Each write's working word, and what a screen reader hears meanwhile. */
  posting: "Posting…",
  postingHeard: "Posting the comment",
  replying: "Replying…",
  replyingHeard: "Posting the reply",
  /** The pick of a part. */
  pick: "Pick a part",
  pickPrompt: {
    desktop: "Click a part to comment on it",
    mobile: "Tap a part to comment on it",
  },
  on: "Comment on",
  screen: "Screen",
  /** A deleted comment that has replies, and the question before a delete. */
  deleted: "Comment deleted",
  deleteQuestion: "Delete this comment?",
  /** Where the shown publication has a thread's part. */
  guess: "May have moved",
  guessLine: "This part may have moved.",
  away: "Not in this publication",
  viewOriginal: "View original",
  expired: "The original publication has expired.",
  /** A version conflict: the thread reloaded and kept the reader's text. */
  conflict: "This thread changed. Check your text, then save again.",
  /** The threads of a merged pull request. */
  readOnly: "This pull request was merged. Its comments are read-only.",
} as const;

/** The count of a thread's replies, under its first comment in a row. */
export function replyCount(replies: number): string {
  return replies === 1 ? "1 reply" : String(replies) + " replies";
}
