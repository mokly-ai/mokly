/**
 * The words of New branch's + and of the New branch dialog, as
 * `viewer-chrome-new-branch.md` gives them. The catalogue's drawings draw the
 * same words from `newBranchCopy` of `docs/mockups/src/fixtures/agent-copy.ts`,
 * and the label comparison reads them here, so each one is a whole literal.
 * The name of a read of the branches is the one word that lives elsewhere:
 * `start-from-list.tsx` writes it at its `Pending`, where the parity checks
 * read a wait's name. The dialog's field, clip and model menu say the words
 * of the Agent tab's composer.
 */
export const newBranchCopy = {
  /** The bar's +, and the dialog's name. */
  title: "New branch",
  /** The branch control's name, which says what it picks. */
  control: (branch: string) => `Start from ${branch}`,
  /** Before the proposed name of the new branch. */
  to: "new branch",
  create: "Create",
  creating: "Creating…",
  creatingHeard: "Creating the branch",
  startFrom: "Start from",
  search: "Search branches",
  /** The rows of the Start from list that name a branch's place. */
  shown: "This branch",
  defaultBranch: "Default",
  /** The Start from list after its read failed. */
  readFailed: "The branches couldn’t load",
  noMatches: "No branches match",
  retry: "Try again",
} as const;
