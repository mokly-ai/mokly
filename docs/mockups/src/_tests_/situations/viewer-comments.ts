import type { ProductSituation } from "../product-situation";

/** The folder of the comments drawings beside the standalone viewer. */
const commentsPath = "product/viewer/standalone/comments";

/** One drawing under the list's page, with its path as a literal. */
function underList<const Name extends string>(name: Name) {
  return {
    path: `${commentsPath}/${name}` as const,
    family: "viewer",
    screen: "standalone",
    name,
    parent: commentsPath,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/**
 * One drawing under a page in the comments folder, with its path as a
 * literal, which the owner table's keys read. `under` is the page's path
 * below the folder.
 */
function commentsOf<const Under extends string, const Name extends string>(
  under: Under,
  name: Name,
) {
  return {
    path: `${commentsPath}/${under}/${name}` as const,
    family: "viewer",
    screen: "standalone",
    name,
    parent: `${commentsPath}/${under}` as const,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/**
 * The comments panel beside the standalone viewer. The list of the shown
 * screen's threads is the folder's canonical drawing, with its empty,
 * loading and failed reads as its states and the Resolved filter as its
 * variant. Under it: the open thread on an instance, with a thread on an
 * element, on the screen, resolved and with a deleted comment; the changes
 * to the reader's own comment, with the delete's question and a version
 * conflict; a refused reply, with the reply while it posts; the places of a
 * thread's part, with a guess, a part not in this publication and an
 * expired original; and the start of a thread on the screen, with the pick
 * of a part, the picked part and the comment while it posts.
 */
export const viewerCommentsSituations = [
  {
    path: commentsPath,
    family: "viewer",
    screen: "standalone",
    name: "comments",
    states: ["default", "empty", "loading", "error"],
  },
  underList("resolved"),
  underList("thread"),
  commentsOf("thread", "element"),
  commentsOf("thread", "screen"),
  commentsOf("thread", "resolved"),
  commentsOf("thread", "deleted"),
  commentsOf("thread", "own"),
  commentsOf("thread/own", "delete"),
  commentsOf("thread/own", "conflict"),
  commentsOf("thread", "refused"),
  // The reply posts: its field keeps the text, disabled, and Reply works.
  { ...commentsOf("thread/refused", "sending"), pending: true },
  underList("place"),
  commentsOf("place", "guess"),
  commentsOf("place", "not-here"),
  commentsOf("place", "expired"),
  underList("new"),
  commentsOf("new", "pick"),
  commentsOf("new", "part"),
  // The comment posts: its field keeps the text, disabled, Pick a part
  // waits disabled, and Comment works.
  { ...commentsOf("new", "posting"), pending: true },
] as const satisfies readonly ProductSituation[];

/**
 * The comments of a merged pull request, read-only: the list, with an open
 * thread as its variant.
 */
export const pullRequestCommentsSituations = [
  {
    path: "product/viewer/pull-request/comments",
    family: "viewer",
    screen: "pull-request",
    name: "comments",
    states: ["default"],
  },
  {
    path: "product/viewer/pull-request/comments/thread",
    family: "viewer",
    screen: "pull-request",
    name: "thread",
    parent: "product/viewer/pull-request/comments",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
