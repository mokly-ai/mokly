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
export type Thread = Schemas["Thread"];
export type ThreadState = Thread["state"];
export type Comment = Schemas["Comment"];
/** Where a thread started: its publication, screen, view and part. */
export type ThreadAnchor = Schemas["Anchor"];

/**
 * The headers of a command that a retry must not repeat. The caller makes one
 * `key` for each new command and passes the same key at each retry of it.
 */
function commandHeaders(key: string) {
  return { ...mutationHeaders(), "Idempotency-Key": key };
}

/**
 * Every thread of a publication in every state, newest first, to the last page,
 * or only those of one screen. The counts of the filter need the whole list, so
 * the read has no cap.
 */
export async function listScreenThreads(
  projectId: string,
  publicationId: string,
  screenPath: string | undefined,
): Promise<Thread[]> {
  const { items } = await followPages<Thread>(
    (cursor) =>
      expectBody((id) =>
        api.GET(
          "/v1/projects/{projectId}/publications/{publicationId}/threads",
          {
            params: {
              path: { projectId, publicationId },
              query: { screenPath, state: "all", limit: 100, cursor },
            },
            headers: correlationHeader(id),
          },
        ),
      ),
    Infinity,
  );
  return items;
}

export function getThread(threadId: string): Promise<Thread> {
  return expectBody((id) =>
    api.GET("/v1/threads/{threadId}", {
      params: { path: { threadId } },
      headers: correlationHeader(id),
    }),
  );
}

/** Start a thread with its first comment. */
export function createThread(
  projectId: string,
  body: Schemas["CreateThread"],
  key: string,
): Promise<Thread> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/threads", {
      params: { path: { projectId }, header: commandHeaders(key) },
      headers: correlationHeader(id),
      body,
    }),
  );
}

/** Resolve or reopen a thread at the version that the reader sees. */
export function setThreadState(
  threadId: string,
  body: Schemas["ResolveThread"],
): Promise<Thread> {
  return expectBody((id) =>
    api.PATCH("/v1/threads/{threadId}", {
      params: { path: { threadId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export function replyToThread(
  threadId: string,
  body: Schemas["Reply"],
  key: string,
): Promise<Comment> {
  return expectBody((id) =>
    api.POST("/v1/threads/{threadId}/comments", {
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
