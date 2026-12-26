/**
 * Keyboard focus after Try again. The button leaves the page when it is
 * pressed, so focus moves to the status that replaces it, and then to the
 * content that replaces the status. Focus moves only while the reader has
 * not moved it: a step that finds focus on another element does nothing.
 * An element of the content that takes no focus yet, such as a preview frame
 * whose page Inspect holds, keeps the step when it comes first, and takes
 * focus once it can. An element that does not show, such as a frame that the
 * Frames filter hides, leaves the step to the next one.
 */

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  type RefCallback,
  type RefObject,
} from "react";

import { useOwnedState } from "./entry_owner.js";

/**
 * Where one recovery is: none, waiting for its status, or for its content.
 * The content's step waits for the element that claimed it, if one did.
 */
type Step = "content" | "status" | { claimed: HTMLElement } | undefined;

/**
 * The focus of one Try again. `retry` wraps the action of the button,
 * `status` receives the status that replaces the button, and `content`
 * receives the content that replaces the status. When several elements of
 * the content attach, the first one that can take focus takes it. `claim`
 * receives an element of the content that takes no focus yet: when it is the
 * first one that shows, the step waits until `content` receives that element.
 */
export class RetryFocus {
  #step: Step;
  #status: HTMLElement | undefined;

  /** Wrap the action of Try again so that its recovery moves focus. */
  retry(action: () => void): () => void;
  retry(action: (() => void) | undefined): (() => void) | undefined;
  retry(action: (() => void) | undefined): (() => void) | undefined {
    if (!action) return undefined;
    return () => {
      this.#step = "status";
      action();
    };
  }

  /** Attach the status that replaces Try again while the content loads. */
  readonly status: RefCallback<HTMLElement> = (element) => {
    if (element) {
      this.#status = element;
      if (this.#step !== "status") return;
      if (focusIsFree(element)) element.focus();
      else this.#step = undefined;
      return;
    }
    const left = this.#status;
    this.#status = undefined;
    // A status that lost focus to the reader passes nothing to the content.
    if (left && left !== left.ownerDocument.activeElement)
      this.#step = undefined;
    else if (this.#step === "status") this.#step = "content";
  };

  /** Attach an element of the content that replaces the status. */
  readonly content: RefCallback<HTMLElement> = (element) => {
    if (!element || !this.#waitsFor(element)) return;
    this.#step = undefined;
    if (!focusIsFree(element)) return;
    element.focus();
    // An element that cannot take focus leaves the step to the next one.
    if (element.ownerDocument.activeElement !== element) this.#step = "content";
  };

  /**
   * Attach an element of the content that takes no focus yet, such as a
   * preview frame whose page Inspect holds. The first one that shows claims
   * the step, so the other elements of the content take no focus.
   */
  claim(element: HTMLElement): void {
    if (shows(element) && this.#waitsFor(element))
      this.#step = { claimed: element };
  }

  /**
   * Whether the step waits for `element`: the status has left, and no other
   * element claimed the step. A claimed element that no longer shows keeps no
   * claim, such as a frame that the compact layout now hides, or a frame's
   * element that a new element replaced.
   */
  #waitsFor(element: HTMLElement): boolean {
    const step = this.#step;
    if (step === undefined || this.#status) return false;
    return (
      typeof step === "string" ||
      step.claimed === element ||
      !shows(step.claimed)
    );
  }
}

/** Whether an element has a box on the page, so that it can take focus. */
function shows(element: HTMLElement): boolean {
  return element.isConnected && element.getClientRects().length > 0;
}

/**
 * Whether focus is on nothing or on the body, as it is after the focused
 * button or status left the page, so that a recovery step may take it.
 */
function focusIsFree(element: HTMLElement): boolean {
  const active = element.ownerDocument.activeElement;
  return active === null || active === element.ownerDocument.body;
}

/**
 * One owner's recovery focus, kept for the owner's lifetime. An `entry`
 * owner, under `entry_owner.ts`, gives each entry its own recovery, so a
 * Try again of one screen moves no focus after a switch to another.
 */
export function useRetryFocus(entry?: string): RetryFocus {
  const [focus] = useOwnedState(entry, () => new RetryFocus());
  return focus;
}

/**
 * The recovery whose content renders below, such as the frames of a stage
 * that replaces its loading state.
 */
export const RetryContent = createContext<RetryFocus | undefined>(undefined);

/**
 * Offer an element of the content to the recovery above, after each commit.
 * While `held`, the element takes no focus yet, so it claims the step.
 */
export function useRetryContent(
  ref: RefObject<HTMLElement | null> | undefined,
  held = false,
): void {
  const recovery = useContext(RetryContent);
  useLayoutEffect(() => {
    const element = ref?.current;
    if (!recovery || !element) return;
    if (held) recovery.claim(element);
    else recovery.content(element);
  });
}

/**
 * Focus an element that shows both the status and the content, such as the
 * comparison stage, and then run the action of Try again. A preview frame
 * does not use it: the frame takes no focus while it loads again.
 */
export function focusThen(
  element: RefObject<HTMLElement | null>,
  action: () => void,
): () => void {
  return () => {
    element.current?.focus();
    action();
  };
}

/**
 * Named refs in which the element of `name` is also offered to `recovery`
 * as its content, such as the heading of the Props panel.
 */
export function useNamedRetryContent<Name extends string>(
  named: (name: Name) => RefCallback<HTMLElement>,
  name: NoInfer<Name>,
  recovery: RetryFocus,
): (name: Name) => RefCallback<HTMLElement> {
  return useMemo(() => {
    const own = named(name);
    const offered: RefCallback<HTMLElement> = (element) => {
      own(element);
      recovery.content(element);
    };
    return (requested) => (requested === name ? offered : named(requested));
  }, [name, named, recovery]);
}
