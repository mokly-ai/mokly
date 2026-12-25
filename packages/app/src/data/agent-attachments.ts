import { api, correlationHeader, expectBody } from "../api/client";
import { unexpectedError } from "../api/errors";
import type { components } from "../api/generated/schema";
import { uploadBytes } from "../api/upload";
import { apiOrigin } from "../config";
import { attachmentUploadUrl } from "../navigation/paths";

/** A file of a message to the agent, as the `message` event gives it. */
export type AgentAttachment = components["schemas"]["AgentAttachment"];

/** The most bytes that one attachment holds. */
export const attachmentBytes = 64_000_000;

/** Upload one file for a later message. Answer with the ID of its attachment. */
export async function uploadAgentAttachment(
  projectId: string,
  file: File,
  signal: AbortSignal,
  onProgress: (done: number) => void,
): Promise<string> {
  const answer = await uploadBytes({
    url: attachmentUploadUrl(apiOrigin, projectId),
    body: file,
    headers: { "X-Mokly-Attachment-Name": encodeURIComponent(file.name) },
    signal,
    onProgress,
  });
  if (
    typeof answer !== "object" ||
    answer === null ||
    !("attachmentId" in answer) ||
    typeof answer.attachmentId !== "string"
  )
    throw unexpectedError();
  return answer.attachmentId;
}

/** Read the bytes of an attachment of a message of the session. */
export function getAgentSessionAttachment(
  projectId: string,
  sessionId: string,
  attachmentId: string,
  signal: AbortSignal,
): Promise<Blob> {
  return expectBody((id) =>
    api.GET(
      "/v1/projects/{projectId}/agent-sessions/{sessionId}/attachments/{attachmentId}",
      {
        params: { path: { projectId, sessionId, attachmentId } },
        headers: correlationHeader(id),
        parseAs: "blob",
        signal,
      },
    ),
  );
}
