import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { components } from "../api/generated/schema";

import { followPages } from "./publications";

type Schemas = components["schemas"];
export type CommentThread = Schemas["CommentThread"];
export type CommentThreadState = CommentThread["state"];
export type Comment = Schemas["Comment"];
/** The branch or pull request that owns a list of threads. */
export type CommentThreadReference =
  Schemas["CreateCommentThread"]["reference"];
/** Where a thread started: its commit, screen, view and part. */
export type CommentThreadAnchor = Schemas["Anchor"];

/**
 * The headers of a command that a retry must not repeat. The caller makes one
 * `key` for each new command and passes the same key at each retry of it.
 */
function commandHeaders(key: string) {
  return { ...mutationHeaders(), "Idempotency-Key": key };
}

/**
 * Every thread of a reference in every state, newest first, to the last page,
 * or only those of one screen. The counts of the filter need the whole list, so
 * the read has no cap.
 */
export async function listScreenCommentThreads(
  projectId: string,
  reference: CommentThreadReference,
  screenPath: string | undefined,
): Promise<CommentThread[]> {
  const ref =
    reference.kind === "branch"
      ? { branch: reference.name }
      : { pullRequest: reference.number };
  const { items } = await followPages<CommentThread>(
    (cursor) =>
      expectBody((id) =>
        api.GET("/v1/projects/{projectId}/comment-threads", {
          params: {
            path: { projectId },
            query: { ...ref, screenPath, state: "all", limit: 100, cursor },
          },
          headers: correlationHeader(id),
        }),
      ),
    Infinity,
  );
  return items;
}

export function getCommentThread(threadId: string): Promise<CommentThread> {
  return expectBody((id) =>
    api.GET("/v1/comment-threads/{threadId}", {
      params: { path: { threadId } },
      headers: correlationHeader(id),
    }),
  );
}

/** Start a thread with its first comment. */
export function createCommentThread(
  projectId: string,
  body: Schemas["CreateCommentThread"],
  key: string,
): Promise<CommentThread> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/comment-threads", {
      params: { path: { projectId }, header: commandHeaders(key) },
      headers: correlationHeader(id),
      body,
    }),
  );
}

/** Resolve or reopen a thread at the version that the reader sees. */
export function setCommentThreadState(
  threadId: string,
  body: Schemas["ResolveCommentThread"],
): Promise<CommentThread> {
  return expectBody((id) =>
    api.PATCH("/v1/comment-threads/{threadId}", {
      params: { path: { threadId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export function replyToCommentThread(
  threadId: string,
  body: Schemas["Reply"],
  key: string,
): Promise<Comment> {
  return expectBody((id) =>
    api.POST("/v1/comment-threads/{threadId}/comments", {
      params: { path: { threadId }, header: commandHeaders(key) },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export function editComment(
  commentId: string,
  body: Schemas["UpdateComment"],
): Promise<Comment> {
  return expectBody((id) =>
    api.PATCH("/v1/comments/{commentId}", {
      params: { path: { commentId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export async function deleteComment(
  commentId: string,
  body: Schemas["DeleteComment"],
): Promise<void> {
  await expectData((id) =>
    api.DELETE("/v1/comments/{commentId}", {
      params: { path: { commentId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}
