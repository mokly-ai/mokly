/**
 * The description in the Browse head comes with the entry's detail. While
 * the detail loads, the head shows `Loading description…`. After a failed
 * load it shows `Description couldn’t be loaded.` with Try again. A static
 * depiction gives Try again an address, which draws it as a link.
 *
 * The line and the description are different elements, each with its own
 * key, so the description mounts as a new element when it replaces the line.
 * The line then leaves the page, and the host's content ref can move focus
 * to the description. A description of more than three lines folds, as
 * `inspect-description-text.tsx` says.
 */

import type { Ref, RefCallback } from "react";

import { TextButton } from "../text-button/text-button.js";

import { InspectDescriptionText } from "./inspect-description-text.js";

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
    <InspectDescriptionText
      contentRef={contentRef}
      description={description}
      key="description"
    />
  );
}
