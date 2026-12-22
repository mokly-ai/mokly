import type { Comment, Thread } from "../../data/comments";

export const threadScope = {
  projectId: "project",
  publicationId: "publication",
  branch: "cal/hero",
  screenPath: "app/home",
};

export function comment(over: Partial<Comment> = {}): Comment {
  return {
    id: "comment-1",
    authorId: "maya",
    authorName: "Maya Chen",
    body: "Could it fill the width?",
    createdAt: "2026-12-22T09:00:00Z",
    updatedAt: "2026-12-22T09:00:00Z",
    deleted: false,
    version: 1,
    canEdit: false,
    canDelete: false,
    ...over,
  };
}

export function thread(over: Partial<Thread> = {}): Thread {
  return {
    id: "thread-1",
    branch: threadScope.branch,
    anchor: {
      publicationId: threadScope.publicationId,
      screenPath: threadScope.screenPath,
      viewport: "mobile",
      colorScheme: "light",
      part: { kind: "screen" },
    },
    state: "open",
    readOnly: null,
    originExpired: false,
    version: 1,
    authorId: "maya",
    authorName: "Maya Chen",
    comments: [comment()],
    canReply: true,
    canResolve: true,
    ...over,
  };
}
