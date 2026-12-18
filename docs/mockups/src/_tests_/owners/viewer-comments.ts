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
  "product/viewer/standalone/comments": commentsPanel,
  "product/viewer/standalone/comments/resolved": commentsPanel,
  "product/viewer/standalone/comments/thread": commentsPanel,
  "product/viewer/standalone/comments/thread/element": commentsPanel,
  "product/viewer/standalone/comments/thread/screen": commentsPanel,
  "product/viewer/standalone/comments/thread/resolved": commentsPanel,
  "product/viewer/standalone/comments/thread/deleted": commentsPanel,
  "product/viewer/standalone/comments/thread/own": commentsPanel,
  "product/viewer/standalone/comments/thread/own/delete": commentsPanel,
  "product/viewer/standalone/comments/thread/own/conflict": commentsPanel,
  "product/viewer/standalone/comments/thread/refused": commentsPanel,
  "product/viewer/standalone/comments/thread/refused/sending": commentsPanel,
  "product/viewer/standalone/comments/place": commentsPanel,
  "product/viewer/standalone/comments/place/guess": commentsPanel,
  "product/viewer/standalone/comments/place/not-here": commentsPanel,
  "product/viewer/standalone/comments/place/expired": commentsPanel,
  "product/viewer/standalone/comments/new": commentsPanel,
  "product/viewer/standalone/comments/new/pick": commentsPanel,
  "product/viewer/standalone/comments/new/part": commentsPanel,
  "product/viewer/standalone/comments/new/posting": commentsPanel,
  "product/viewer/pull-request/comments": commentsPanel,
  "product/viewer/pull-request/comments/thread": commentsPanel,
} as const satisfies Record<string, Owner>;
