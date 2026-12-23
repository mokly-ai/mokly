import {
  api,
  correlationHeader,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { components } from "../api/generated/schema";

export type Feedback = components["schemas"]["SendFeedback"];

/** Email a message with its files to the Mokly team. */
export async function sendFeedback(feedback: Feedback): Promise<void> {
  await expectData((id) =>
    api.POST("/v1/feedback", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: feedback,
    }),
  );
}
