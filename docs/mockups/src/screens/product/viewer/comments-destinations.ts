/**
 * The paths of the comments drawings, which their links and their entries
 * name: the list beside the branch viewer, the open thread, the
 * changes to the reader's own comment, the reply's writes, the place
 * states, the start of a thread, and the read-only comments of a merged
 * pull request.
 */
export const commentsPath = "app/viewer/branch/comments";
export const threadPath = commentsPath + "/thread";
export const ownPath = threadPath + "/own";
export const refusedPath = threadPath + "/refused";
export const placePath = commentsPath + "/place";
export const newPath = commentsPath + "/new";
export const mergedPath = "app/viewer/pull-request/comments";

/** The ready viewer that Close and the Comments control return to. */
export const viewerPath = "app/viewer/branch";

/** The pull request's ready viewer, which its panel's Close returns to. */
export const pullRequestPath = "app/viewer/pull-request";
