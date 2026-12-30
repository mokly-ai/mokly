import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
} from "../api/client";
import type { components, operations } from "../api/generated/schema";

import { followPages } from "./publications";
import type { Page, PagedItems } from "./publications";

type Schemas = components["schemas"];

/** One thread of a project: a named piece of work on one branch. */
export type Thread = Schemas["Thread"];
/** The answer of Create thread, with the first session of a message. */
export type CreatedThread = Schemas["CreatedThread"];
export type CreateThread = Schemas["CreateThread"];
/** The fields of a thread that a person changes. */
export type ThreadChange = Pick<
  Schemas["UpdateThread"],
  "title" | "branch" | "archived"
>;
/** The one reference whose thread an open gives. */
export type OpenedReference = { branch: string } | { pullRequest: number };

type ThreadsQuery = NonNullable<
  operations["listThreads"]["parameters"]["query"]
>;
type ThreadState = NonNullable<ThreadsQuery["state"]>;

/** One page of the project's threads, the newest activity first. */
function listThreads(
  projectId: string,
  query: ThreadsQuery,
): Promise<Page<Thread>> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/threads", {
      params: { path: { projectId }, query },
      headers: correlationHeader(id),
    }),
  );
}

/** The project's threads of one state, to the last page or to the cap. */
export function everyThread(
  projectId: string,
  state: ThreadState = "active",
): Promise<PagedItems<Thread>> {
  return followPages((cursor) => listThreads(projectId, { state, cursor }));
}

/** One thread, by its short ID or its UUID. */
export function getThread(
  projectId: string,
  threadRef: string,
): Promise<Thread> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/threads/{threadRef}", {
      params: { path: { projectId, threadRef } },
      headers: correlationHeader(id),
    }),
  );
}

/** Make a thread with its branch, and with a first message to Claude. */
export function createThread(
  projectId: string,
  body: CreateThread,
): Promise<CreatedThread> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/threads", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

/** The thread of a branch or a pull request, which the route makes or restores. */
export function openThread(
  projectId: string,
  reference: OpenedReference,
): Promise<Thread> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/threads/open", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: reference,
    }),
  );
}

/** Change a thread's title or branch, or archive or restore it. */
export function updateThread(
  projectId: string,
  threadId: string,
  change: ThreadChange,
): Promise<Thread> {
  return expectBody((id) =>
    api.PATCH("/v1/projects/{projectId}/threads/{threadRef}", {
      params: {
        path: { projectId, threadRef: threadId },
        header: mutationHeaders(),
      },
      headers: correlationHeader(id),
      body: change,
    }),
  );
}
