/**
 * The words of threads, as `viewer-chrome-threads.md`,
 * `viewer-chrome-new-thread.md` and `viewer-chrome-palette.md` give them. The
 * catalogue's drawings draw the same words from
 * `docs/mockups/src/fixtures/threads.ts`, and the label comparison reads them
 * here, so each one is a whole literal.
 */
export const threadCopy = {
  title: "Threads",
  /** The + of the panel, and the name of the box that it opens. */
  add: "New thread",
  more: (title: string) => `More for ${title}`,
  resize: "Resize threads",
  working: "Claude is working",
  /** The row's menu. */
  rename: "Rename",
  changeBranch: "Change branch",
  archive: "Archive",
  /** The name of the title's field, in the panel and in the box. */
  field: "Thread title",
  readFailed: "Threads couldn’t load",
  retry: "Try again",
  /** The lists of branches, in Change branch and in the box. */
  searchBranches: "Search branches",
  branchesFailed: "The branches couldn’t load",
  noBranches: "No branches match",
  /** A branch that belongs to another thread, in the list of Change branch. */
  taken: (title: string) => `In ${title}`,
  close: "Close",
  /** The route of a thread's address. */
  opening: "Opening the thread",
  openFailed: "This thread couldn’t load",
  /** What a refused change of a thread says where the shared copy does not. */
  branchTaken: "That branch belongs to another thread.",
  /** The New thread box. */
  box: {
    message: "Message Claude (optional)",
    from: "from",
    /** The name of the start branch's control, which says what it picks. */
    start: (branch: string) => `Start from ${branch}`,
    startFrom: "Start from",
    create: "Create thread",
    /** What a phone's foot has room for. */
    createShort: "Create",
    creating: "Creating…",
    creatingHeard: "Creating the thread",
    failed: "The branch couldn’t be created on GitHub.",
    startMissing:
      "The start branch is no longer on GitHub. Pick another branch.",
  },
  /** The Agent tab where no thread stands, such as on the default branch. */
  onMain: "Work with Claude in a thread",
  /** The groups of the command palette, and the default branch's line there. */
  palette: {
    add: "Add from a branch or pull request",
    archived: "Archived",
    main: "Default branch",
  },
} as const;
