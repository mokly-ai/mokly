/**
 * The intent on a link of the shell, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md#intent):
 * a pointer that rests on the link for `INTENT_REST_MS`, keyboard focus that
 * rests on it for as long, or a press of a pointer or a touch that starts on
 * it. A touch gives only the press. The intent listens at the shell's root,
 * as its clicks do, and it counts only on a link whose plain click the shell
 * opens in place, by the same rules as the click. A press with a modifier
 * key or another button gives no intent.
 */

import { useEffect, useRef, type RefObject } from "react";

import type { ShellRoute } from "./routes.js";
import { useStandbyOwner } from "./standby_context.js";
import { standbyRequest } from "./standby_request.js";
import type { ShellClickEvent } from "./store_browser_routes.js";
import type { ShellStore } from "./store_context.js";

/** How long a pointer or focus rests on a link before it gives an intent. */
export const INTENT_REST_MS = 100;

/** The activation of a plain click, for an intent that has no press. */
const PLAIN = {
  button: 0,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
};

/** An event of the browser as the click rules read it. */
function activation(
  event: Event,
  press: Pick<
    ShellClickEvent,
    "altKey" | "button" | "ctrlKey" | "metaKey" | "shiftKey"
  >,
): ShellClickEvent {
  return {
    target: event.target,
    currentTarget: event.currentTarget,
    defaultPrevented: false,
    button: press.button,
    altKey: press.altKey,
    ctrlKey: press.ctrlKey,
    metaKey: press.metaKey,
    shiftKey: press.shiftKey,
    nativeEvent: event,
    preventDefault: () => undefined,
  };
}

/** The link under an event's target, if any. */
function linkOf(event: Event): Element | undefined {
  return event.target instanceof Element
    ? (event.target.closest("a[href]") ?? undefined)
    : undefined;
}

/** A rest on one link, which gives an intent unless it ends first. */
interface Rest {
  link: Element;
  timer: ReturnType<typeof setTimeout>;
}

/** Start the standby of each link of the shell at an intent on it. */
export function useStandbyIntent(
  root: RefObject<HTMLElement | null>,
  store: ShellStore,
): void {
  const owner = useStandbyOwner();
  const latest = useRef(store);
  latest.current = store;
  useEffect(() => {
    const element = root.current;
    if (!element || !owner) return;
    const intend = (route: ShellRoute) => {
      const current = latest.current;
      const request = standbyRequest(
        current.catalogue,
        current.state.route,
        route,
      );
      if (request) owner.intend(request);
    };
    // The route of the link that the event names, read while the event
    // still has its path.
    const routeOf = (event: Event, press = PLAIN) =>
      latest.current.interactive
        ? latest.current.linkRoute(activation(event, press))
        : undefined;
    const rests: { focus?: Rest; pointer?: Rest } = {};
    const stop = (kind: keyof typeof rests) => {
      clearTimeout(rests[kind]?.timer);
      delete rests[kind];
    };
    const rest = (kind: keyof typeof rests, event: Event) => {
      const link = linkOf(event);
      if (link && rests[kind]?.link === link) return;
      stop(kind);
      const route = link && routeOf(event);
      if (!link || !route) return;
      rests[kind] = {
        link,
        timer: setTimeout(() => {
          delete rests[kind];
          intend(route);
        }, INTENT_REST_MS),
      };
    };
    const leave = (kind: keyof typeof rests, event: Event) => {
      const next = (event as FocusEvent | PointerEvent).relatedTarget;
      const held = rests[kind]?.link;
      if (held && !(next instanceof Node && held.contains(next))) stop(kind);
    };
    const over = (event: PointerEvent) => {
      if (event.pointerType !== "touch") rest("pointer", event);
    };
    const out = (event: PointerEvent) => leave("pointer", event);
    const focus = (event: FocusEvent) => rest("focus", event);
    const blur = (event: FocusEvent) => leave("focus", event);
    const press = (event: PointerEvent) => {
      const route = routeOf(event, event);
      if (route) intend(route);
    };
    element.addEventListener("pointerover", over);
    element.addEventListener("pointerout", out);
    element.addEventListener("focusin", focus);
    element.addEventListener("focusout", blur);
    element.addEventListener("pointerdown", press);
    return () => {
      stop("focus");
      stop("pointer");
      element.removeEventListener("pointerover", over);
      element.removeEventListener("pointerout", out);
      element.removeEventListener("focusin", focus);
      element.removeEventListener("focusout", blur);
      element.removeEventListener("pointerdown", press);
    };
  }, [owner, root]);
}
