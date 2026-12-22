import type { Owner } from "../app-regions";

/**
 * The comments panel beside the viewer, with its pins, which the app does
 * not draw yet. Each drawing answers to the panel's module once it arrives,
 * so the comparison waits for that file rather than crediting the bar's.
 */
const commentsPanel: Owner = {
  region: "comments",
  pending: "viewer/comments/panel.tsx",
};

export const viewerCommentsOwners = {
  "app/viewer/branch/comments": commentsPanel,
  "app/viewer/branch/comments/resolved": commentsPanel,
  "app/viewer/branch/comments/thread": commentsPanel,
  "app/viewer/branch/comments/thread/element": commentsPanel,
  "app/viewer/branch/comments/thread/screen": commentsPanel,
  "app/viewer/branch/comments/thread/resolved": commentsPanel,
  "app/viewer/branch/comments/thread/deleted": commentsPanel,
  "app/viewer/branch/comments/thread/own": commentsPanel,
  "app/viewer/branch/comments/thread/own/delete": commentsPanel,
  "app/viewer/branch/comments/thread/own/conflict": commentsPanel,
  "app/viewer/branch/comments/thread/refused": commentsPanel,
  "app/viewer/branch/comments/thread/refused/sending": commentsPanel,
  "app/viewer/branch/comments/place": commentsPanel,
  "app/viewer/branch/comments/place/guess": commentsPanel,
  "app/viewer/branch/comments/place/not-here": commentsPanel,
  "app/viewer/branch/comments/place/expired": commentsPanel,
  "app/viewer/branch/comments/new": commentsPanel,
  "app/viewer/branch/comments/new/pick": commentsPanel,
  "app/viewer/branch/comments/new/part": commentsPanel,
  "app/viewer/branch/comments/new/posting": commentsPanel,
  "app/viewer/pull-request/comments": commentsPanel,
  "app/viewer/pull-request/comments/thread": commentsPanel,
} as const satisfies Record<string, Owner>;
