/**
 * The line of Inspect's head where the description goes. The description,
 * the rationale, and the related docs come with the entry's detail, so until
 * it arrives one line stands for the three: `Loading description…` while it
 * loads, or after a failed load `Description couldn’t be loaded.` with Try
 * again. A static depiction that runs no script gives Try again an address,
 * which draws it as a link.
 *
 * The line and the description are different elements, each with its own
 * key, so the description mounts as a new element when it replaces the line.
 * The line then leaves the page, and the host's content ref can move focus
 * to the description.
 */

import type { Ref, RefCallback } from "react";

import { TextButton } from "../text-button/text-button.js";

/** The state of the entry's text while its detail has not arrived. */
export type InspectHeadPending = "failed" | "loading";

/** The description, or the line that stands for it until the detail arrives. */
export function InspectHeadDescription({
  contentRef,
  description,
  focusRef,
  onRetry,
  pending,
  retryHref,
}: {
  contentRef?: RefCallback<HTMLElement> | undefined;
  description?: string | undefined;
  focusRef?: Ref<HTMLParagraphElement> | undefined;
  onRetry?: (() => void) | undefined;
  pending?: InspectHeadPending | undefined;
  retryHref?: string | undefined;
}) {
  if (pending === "loading")
    return (
      <p
        className="mbk-inspect-description mbk-reset"
        data-inspect-description="loading"
        key="loading"
        ref={focusRef}
        role="status"
        tabIndex={focusRef === undefined ? undefined : -1}
      >
        Loading description…
      </p>
    );
  if (pending === "failed")
    return (
      <div
        className="mbk-inspect-description mbk-reset"
        data-inspect-description="failed"
      >
        <p className="mbk-reset" role="alert">
          Description couldn’t be loaded.
        </p>
        <TextButton href={retryHref} onClick={onRetry}>
          Try again
        </TextButton>
      </div>
    );
  if (!description) return null;
  return (
    <p
      className="mbk-inspect-description mbk-reset"
      key="description"
      ref={contentRef}
      tabIndex={contentRef === undefined ? undefined : -1}
    >
      {description}
    </p>
  );
}
