/**
 * The words of the Comments tab and its pins, as the drawings of
 * `docs/mockups/src/fixtures/comment-copy.ts` say them, so the tab's
 * app-parity owner reads them here, and the names that a screen reader
 * hears while a write that no drawing shows runs.
 */
export const commentCopy = {
  /** The tab's label and the thread's way back to the list. */
  title: "Comments",
  /** The filter of the list, and the name of its group. */
  filter: "Show",
  open: "Open",
  resolved: "Resolved",
  all: "All",
  /** The list's wait, its empty states and its failed read. */
  reading: "Reading comments",
  empty: "No comments yet",
  emptyOpen: "No open comments",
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
  post: "Post comment",
  partField: "Add a comment",
  replyField: "Reply",
  editField: "Edit comment",
  /** Each write's working word, and what a screen reader hears meanwhile. */
  posting: "Posting…",
  postingHeard: "Posting the comment",
  replying: "Replying…",
  replyingHeard: "Posting the reply",
  /** What a screen reader hears while the thread's other writes run. */
  savingHeard: "Saving the comment",
  deletingHeard: "Deleting the comment",
  resolvingHeard: "Resolving the thread",
  reopeningHeard: "Reopening the thread",
  /** The pick of a part. */
  pick: "Pick a part",
  pickPrompt: {
    desktop: "Click a part to comment on it",
    mobile: "Tap a part to comment on it",
  },
  on: "Comment on",
  screen: "Screen",
  /** The part name of a thread on the whole screen, in a row and a head. */
  wholeScreen: "Whole screen",
  /** A deleted comment that has replies, and the question before a delete. */
  deleted: "Comment deleted",
  deleteQuestion: "Delete this comment?",
  /** Where the shown publication has a thread's part. */
  guess: "May have moved",
  guessLine: "This part may have moved.",
  away: "Not in this publication",
  viewOriginal: "View original",
  expired: "The original publication has expired.",
  /** A thread whose view the stage hides. */
  hiddenView: "This view is hidden.",
  showView: "Show it",
  hiddenMark: "Hidden view",
  /** The name of an element whose tag has no word of its own. */
  element: "Element",
  /** A version conflict: the thread reloaded and kept the reader's text. */
  conflict: "This thread changed. Check your text, then save again.",
  /** Leaving the screen with a draft that is not sent. */
  discardQuestion: "Discard this draft?",
  discard: "Discard",
  keepWriting: "Keep writing",
  /** The comments of a pull request that takes no new comments. */
  merged: "This pull request was merged. It takes no new comments.",
  closed: "This pull request is closed. It takes no new comments.",
} as const;

/** The field of a new thread on the whole screen, such as Comment on Home. */
export function screenField(screen: string): string {
  return commentCopy.on + " " + screen;
}

/** The count of a thread's replies, under its first comment in a row. */
export function replyCount(replies: number): string {
  return replies === 1 ? "1 reply" : String(replies) + " replies";
}

/**
 * The name of a comment's menu, which says whose comment it acts on, where
 * the comment names an author.
 */
export function commentMenuName(author: string): string {
  return author === ""
    ? "Actions for this comment"
    : "Actions for " + author + "’s comment";
}

/** The words of the common tags, which name an element part. */
export const elementWords: Readonly<Record<string, string>> = {
  a: "Link",
  button: "Button",
  form: "Form",
  footer: "Footer",
  header: "Header",
  h1: "Heading",
  h2: "Heading",
  h3: "Heading",
  h4: "Heading",
  h5: "Heading",
  h6: "Heading",
  img: "Image",
  input: "Field",
  label: "Label",
  li: "List item",
  nav: "Navigation",
  ol: "List",
  p: "Paragraph",
  section: "Section",
  select: "Field",
  svg: "Picture",
  table: "Table",
  textarea: "Field",
  ul: "List",
};

/**
 * A pin's name: the thread's author, what it is on, and, for a guessed place,
 * that the part may have moved, such as "Maya Chen, Button · hero". A thread
 * that names no author gives only the part.
 */
export function pinWords(
  author: string | null,
  part: string,
  guess: boolean,
): string {
  const named = author === null ? part : `${author}, ${part}`;
  return guess ? `${named}, ${commentCopy.guess.toLowerCase()}` : named;
}
