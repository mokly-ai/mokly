/**
 * The head of Inspect and the section of an entry's rationale. The head
 * names the entry: its title, the `Component` kind tag of a component, and
 * its change status, then its description and its Details rows, which the
 * host draws with `@mokly/ui/metadata-row`. Until the entry's detail, which
 * carries the description, arrives, a waiting line or a failed line with
 * Try again stands where the description goes.
 */

import type { ReactNode, Ref, RefCallback } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

import {
  InspectHeadDescription,
  type InspectHeadPending,
} from "./inspect-head-description.js";

export function InspectHead({
  children,
  component = false,
  contentRef,
  description,
  focusRef,
  onRetry,
  pending,
  retryHref,
  title,
  status,
}: {
  /** The Details rows, such as the path and the source. */
  children?: ReactNode;
  /** Whether the entry is a component, which adds the kind tag. */
  component?: boolean | undefined;
  /**
   * Receives the description, or the title when the entry has none, once
   * the text shows, which the host focuses after Try again.
   */
  contentRef?: RefCallback<HTMLElement> | undefined;
  /** The entry's description; an empty one draws no line. */
  description?: string | undefined;
  /** Receives the waiting line, which the host focuses after Try again. */
  focusRef?: Ref<HTMLParagraphElement> | undefined;
  /** Receives each press of Try again. */
  onRetry?: (() => void) | undefined;
  /**
   * The state of the entry's detail until it arrives: `loading` draws
   * `Loading description…`, and `failed` draws `Description couldn’t be
   * loaded.` with Try again, in place of the description.
   */
  pending?: InspectHeadPending | undefined;
  /**
   * The address that Try again opens in a static depiction, such as the
   * document that shows the detail loading again.
   */
  retryHref?: string | undefined;
  /** The entry's change status, such as a `ChangeStatus`. */
  status?: ReactNode;
  title: string;
}) {
  // The title stands for the text of an entry without a description.
  const titleRef = pending || description ? undefined : contentRef;
  return (
    <section
      aria-label="Details"
      className="mbk-inspect-section mbk-inspect-head mbk-reset"
      data-inspect-section="details"
    >
      <div className="mbk-inspect-title mbk-reset">
        <h2
          className="mbk-reset"
          ref={titleRef}
          tabIndex={titleRef === undefined ? undefined : -1}
        >
          {title}
        </h2>
        {component ? (
          <span className="mbk-inspect-kind mbk-reset">
            <CanvasIcon name="component" size={12} />
            Component
          </span>
        ) : null}
        {status}
      </div>
      <InspectHeadDescription
        contentRef={contentRef}
        description={description}
        focusRef={focusRef}
        onRetry={onRetry}
        pending={pending}
        retryHref={retryHref}
      />
      <div className="mbk-inspect-rows mbk-reset">{children}</div>
    </section>
  );
}

/**
 * Why the entry exists, in a quiet section named for the entry's kind, such
 * as `Why this screen`.
 */
export function InspectRationale({
  noun,
  text,
}: {
  /** The entry's kind in lower case, such as `screen`. */
  noun: string;
  text: string;
}) {
  const label = `Why this ${noun}`;
  return (
    <section
      aria-label={label}
      className="mbk-inspect-section mbk-reset"
      data-inspect-section="rationale"
    >
      <h3 className="mbk-inspect-section-head mbk-reset">{label}</h3>
      <p className="mbk-inspect-rationale mbk-reset">{text}</p>
    </section>
  );
}
