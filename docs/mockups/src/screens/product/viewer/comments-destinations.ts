/**
 * The paths of the comments drawings, which their links and their entries
 * name: the list on the branch viewer's Comments tab, the open thread, the
 * changes to the reader's own comment, the reply's writes, the place
 * states, the views that the stage hides, the phone's closed sheet, the
 * start of a thread, and the comments of a pull request that takes no new
 * comments.
 */
export const commentsPath = "app/viewer/branch/comments";
export const resolvedPath = commentsPath + "/resolved";
export const threadPath = commentsPath + "/thread";
export const ownPath = threadPath + "/own";
export const refusedPath = threadPath + "/refused";
export const placePath = commentsPath + "/place";
export const hiddenPath = commentsPath + "/hidden";
export const closedPath = commentsPath + "/closed";
export const newPath = commentsPath + "/new";
export const mergedPath = "app/viewer/pull-request/comments";

/** The ready viewer that View original's publication leads back from. */
export const viewerPath = "app/viewer/branch";
