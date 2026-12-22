import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { components } from "../api/generated/schema";
import type { ScreenGrant } from "../api/types";

import type { PublicationRef } from "./publications";

type Schemas = components["schemas"];
/** The live sandbox that shows a project reader a reference with nothing ready. */
export type ViewSandbox = Schemas["ViewSandbox"];
export type ViewSandboxReference = Schemas["ViewSandboxReference"];

/** The start's reference for one branch or pull request address. */
export function viewSandboxReference(
  ref: PublicationRef,
): ViewSandboxReference {
  return ref.kind === "branch"
    ? { kind: "branch", name: ref.name }
    : { kind: "pull-request", number: ref.number };
}

/**
 * Start the view sandbox of a reference at its head, or at `commit`, resume
 * it, or read it while it runs.
 */
export function startViewSandbox(
  projectId: string,
  ref: PublicationRef,
  commit: string | null = null,
): Promise<ViewSandbox> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/view-sandboxes", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: { reference: viewSandboxReference(ref), commit },
    }),
  );
}

export function getViewSandbox(
  projectId: string,
  viewSandboxId: string,
): Promise<ViewSandbox> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}", {
      params: { path: { projectId, viewSandboxId } },
      headers: correlationHeader(id),
    }),
  );
}

/** Record that a visible tab shows the view sandbox, for its pause. */
export function reportViewSandboxReader(
  projectId: string,
  viewSandboxId: string,
): Promise<void> {
  return expectData((id) =>
    api.POST("/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/reader", {
      params: {
        path: { projectId, viewSandboxId },
        header: mutationHeaders(),
      },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

export function issueViewSandboxScreenGrant(
  projectId: string,
  viewSandboxId: string,
  signal?: AbortSignal,
): Promise<ScreenGrant> {
  return expectBody((id) =>
    api.POST(
      "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants",
      {
        params: {
          path: { projectId, viewSandboxId },
          header: mutationHeaders(),
        },
        headers: correlationHeader(id),
        signal,
      },
    ),
  );
}
