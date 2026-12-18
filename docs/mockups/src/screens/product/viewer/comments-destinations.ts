/**
 * The paths of the comments drawings, which their links and their entries
 * name: the list beside the standalone viewer, the open thread, the
 * changes to the reader's own comment, the reply's writes, the place
 * states, the start of a thread, and the read-only comments of a merged
 * pull request.
 */
export const commentsPath = "product/viewer/standalone/comments";
export const threadPath = commentsPath + "/thread";
export const ownPath = threadPath + "/own";
export const refusedPath = threadPath + "/refused";
export const placePath = commentsPath + "/place";
export const newPath = commentsPath + "/new";
export const mergedPath = "product/viewer/pull-request/comments";

/** The ready viewer that Close and the Comments control return to. */
export const viewerPath = "product/viewer/standalone";

/** The pull request's ready viewer, which its panel's Close returns to. */
export const pullRequestPath = "product/viewer/pull-request";
