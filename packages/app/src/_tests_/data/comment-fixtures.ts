import type { Comment, Thread } from "../../data/comments";
import { pathEntry } from "../../data/thread-entry";

export const shownScreen = "app/home";
export const shownCommit = "a".repeat(40);

export const threadScope = {
  projectId: "project",
  reference: { kind: "branch", name: "cal/hero" } as const,
  branch: "cal/hero",
  entry: pathEntry(shownScreen),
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
    pullRequest: null,
    anchor: {
      commit: shownCommit,
      screenPath: shownScreen,
      viewport: "mobile",
      colorScheme: "light",
      part: { kind: "screen" },
    },
    state: "open",
    readOnly: null,
    version: 1,
    authorId: "maya",
    authorName: "Maya Chen",
    comments: [comment()],
    canReply: true,
    canResolve: true,
    ...over,
  };
}
