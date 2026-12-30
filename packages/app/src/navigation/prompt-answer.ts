import { oauthAuthorizationReturn } from "../api/oauth_clients";
import type { OutsideApp } from "../api/types";

import { outsideAnswer } from "./outside-request";
import type { OutsideRequest } from "./outside-request";
import type { RequestError } from "./request-rules";

/**
 * An answer that the approval page opens at once, with no press of the reader.
 * Only these two makers build one, so a website that Mokly has not checked
 * cannot use the page to send a reader to itself.
 */
export class PromptAnswer {
  readonly #target: URL;

  private constructor(target: URL) {
    this.#target = target;
  }

  /** The address that the answer opens. */
  get href(): string {
    return this.#target.href;
  }

  /**
   * The refusal of a known client's request, or nothing for a redirect that
   * the shared list does not give to the client.
   */
  static ofKnownClient(
    ...back: Parameters<typeof oauthAuthorizationReturn>
  ): PromptAnswer | undefined {
    const target = oauthAuthorizationReturn(...back);
    return target && new PromptAnswer(target);
  }

  /**
   * The refusal of an outside app's request, or nothing for the website of an
   * unchecked app. An app on the reader's computer waits for its answer, and
   * its redirect opens no page of someone else.
   */
  static ofOutsideApp(
    request: OutsideRequest,
    app: OutsideApp,
    result: { error: RequestError; iss: string },
  ): PromptAnswer | undefined {
    return app.verified || request.redirect.protocol !== "https:"
      ? new PromptAnswer(outsideAnswer(request, result))
      : undefined;
  }
}
