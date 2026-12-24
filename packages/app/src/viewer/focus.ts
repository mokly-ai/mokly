import { useEffect, useLayoutEffect, useRef } from "react";

import { packageRoot } from "../layout/drag-covers";
import { removeQueryKeys } from "../navigation/query";
import { pagePath, viewerPage } from "../navigation/viewer-path";
import { splitDialogQuery } from "../settings/routes";

import type { ViewerAction } from "./bar";

/** Whether a frame, such as a preview on the stage, has the focus. */
export function inFrame(): boolean {
  return document.activeElement?.tagName === "IFRAME";
}

/**
 * What an overlay was opened from: one of the bar's cloud actions, whichever
 * control carried it, or a control beside the stage that is none of them,
 * such as the Agent tab's Open billing.
 */
export type OverlayOpener = ViewerAction | "stage-open-billing";

/** The slot that carries an opener now, or none while nothing carries it. */
export type CarrierLookup = (opener: OverlayOpener) => HTMLSpanElement | null;

const focusable =
  "button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

function focusableInside(
  slot: HTMLSpanElement | null,
): HTMLElement | undefined {
  const target = slot?.querySelector<HTMLElement>(focusable);
  if (!target?.isConnected) return undefined;
  const style = window.getComputedStyle(target);
  const bounds = target.getBoundingClientRect();
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    return undefined;
  }
  return target;
}

/** Whether focus on this element shows the focus ring. */
export function showsRing(element: Element | null): boolean {
  return element?.matches(":focus-visible") ?? false;
}

/**
 * Focus a control that a script gives the focus back to. `ring` says whether
 * the reader was using the keyboard: without it the control takes the focus
 * and draws no ring, where a browser would draw one after any key, also
 * after the Escape that closed what a pointer opened.
 */
export function giveFocus(target: HTMLElement, ring: boolean): void {
  if (ring) {
    target.focus();
    return;
  }
  // A focused element keeps its ring until it takes the focus again.
  if (target === document.activeElement) target.blur();
  target.focus({ preventScroll: true, focusVisible: false });
}

function focusInside(
  target: HTMLElement | undefined,
  ring: boolean,
): HTMLElement | undefined {
  if (!target) return undefined;
  giveFocus(target, ring);
  return target.contains(document.activeElement) ? target : undefined;
}

// The stage and its controls stay mounted beneath an overlay. The opener lives
// in document scope because Back can reconstruct the route, a catalogue load
// can hand its carrier from fallback chrome to package chrome, and the bar can
// change composition, which moves the action between its own trigger and More.
let opener: { action: OverlayOpener; pathname: string } | undefined;

/** What an overlay covers, kept in document scope as its opener is. */
interface Covered {
  /** The place that the address named last while the overlay was open. */
  place: string;
  /** What had the focus as the overlay opened, which its frame focuses again. */
  returned: Element | null;
  /** Whether that focus showed its ring, as the keyboard's does. */
  ring: boolean;
}

let covered: Covered | undefined;

// When the move to the viewer after a choice gives up. A chosen branch
// rebuilds the route as its address resolves, so the move outlives the screen.
let arrivingUntil: number | undefined;

const panelKeys = new Set(["panel"]);

/**
 * The place that an address names: the page and its selection, without the
 * keys that only open an overlay over it. A dismissed overlay leaves the
 * place as it was, and a choice in one leads to another place.
 */
export function addressPlace(pathname: string, search: string): string {
  const page = viewerPage(pathname, search);
  const query = removeQueryKeys(splitDialogQuery(page.query).page, panelKeys);
  const parameters = new URLSearchParams(query);
  parameters.sort();
  return `${page.path}?${parameters.toString()}`;
}

// A package load can temporarily remove every slot while replacing the cloud
// fallback with its ready shell. Keep the opening action long enough for a
// real catalogue read, but never long enough to take focus much later.
const restoreWindowMs = 5_000;

function here(): string {
  return typeof window === "undefined"
    ? ""
    : pagePath(window.location.pathname);
}

/** Name the action a press is opening an overlay for, on the page it is on. */
export function overlayOpening(action: OverlayOpener): void {
  opener = { action, pathname: here() };
}

/**
 * Settle the focus once an overlay ends.
 *
 * A dismissed overlay returns it to the control that carries the opening
 * action: the action's own trigger, or More while More carries it. `carrier`
 * answers from the bar's placement, so it names whichever control the bar
 * draws for the action now. The control draws its ring only when the reader
 * opened the overlay from the keyboard.
 *
 * A choice that led to another `place`, such as a branch or a screen, moves
 * the focus to the viewer instead, without a ring: the reader has arrived,
 * and the control they came through is no longer what they are at. The
 * viewer's root hears the viewer's keys, and Tab goes on from its start.
 *
 * Remember the action across a fallback/package handoff, a route
 * reconstruction or a change of the bar's composition; opening an overlay
 * itself keeps the stage mounted. Remember the page too: a reader who leaves
 * the page has left its controls.
 * The move is retried for a bounded window, because the chrome the overlay
 * ends onto may still be resolving what its controls can do, and because an
 * intention held indefinitely would eventually take focus from wherever the
 * reader had moved it.
 */
export function useOverlayFocus(
  open: string | undefined,
  place: string,
  carrier: CarrierLookup,
): void {
  const lookup = useRef(carrier);
  lookup.current = carrier;
  const arrival = useRef(place);
  arrival.current = place;

  // Before the overlay's frame takes the focus, which it does in an effect.
  useLayoutEffect(() => {
    if (open === undefined) return;
    if (covered) {
      covered.place = place;
      return;
    }
    const returned = document.activeElement;
    covered = { place, returned, ring: showsRing(returned) };
  }, [open, place]);

  useEffect(() => {
    if (open !== undefined) {
      arrivingUntil = undefined;
      return;
    }
    const ended = covered;
    covered = undefined;
    const limit = performance.now() + restoreWindowMs;
    if (ended !== undefined && ended.place !== arrival.current) {
      opener = undefined;
      arrivingUntil = limit;
    }
    const arrived = arrivingUntil !== undefined;
    const pending = opener;
    if (ended === undefined && pending === undefined && !arrived) return;
    const ring = ended?.ring ?? true;
    const expires = arrivingUntil ?? limit;
    let frame = 0;
    let focused: HTMLElement | undefined;
    let returned = ended?.returned ?? null;
    let stopped = false;
    const cancel = () => {
      stopped = true;
      if (opener === pending) opener = undefined;
      arrivingUntil = undefined;
      cancelAnimationFrame(frame);
    };
    // The overlay's frame has focused what had the focus before it, with the
    // ring that the last key press gives it.
    const settleReturned = () => {
      const active = document.activeElement;
      if (returned === null || active !== returned) return;
      returned = null;
      if (!(active instanceof HTMLElement) || active === document.body) return;
      if (arrived) active.blur();
      else if (!ring && showsRing(active)) giveFocus(active, false);
    };
    const restore = () => {
      if (stopped || opener !== pending) return;
      if (
        performance.now() >= expires ||
        (pending !== undefined && pending.pathname !== here())
      ) {
        cancel();
        return;
      }
      settleReturned();
      const target = arrived
        ? packageRoot(document)
        : pending && focusableInside(lookup.current(pending.action));
      const active = document.activeElement;
      const held =
        target?.contains(active) === true ||
        (focused?.isConnected === true && focused.contains(active));
      const stillDismissing = active?.closest('[role="dialog"]') != null;
      const free =
        active === null ||
        active === document.body ||
        active === document.documentElement;
      if (held) {
        focused = target?.contains(active) ? target : focused;
      } else if (free) {
        focused = focusInside(target, ring && !arrived) ?? focused;
      } else if (!stillDismissing) {
        cancel();
        return;
      }
      frame = requestAnimationFrame(restore);
    };
    document.addEventListener("keydown", cancel, true);
    document.addEventListener("pointerdown", cancel, true);
    restore();
    return () => {
      document.removeEventListener("keydown", cancel, true);
      document.removeEventListener("pointerdown", cancel, true);
      cancelAnimationFrame(frame);
    };
  }, [open]);
}
