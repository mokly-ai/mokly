/** The navigations of cross-origin frames, which a mount must never race. */

import type { FrameAdapter } from "../frame_adapter.js";
import { hostOrigin } from "../probe/values.js";

import { FrameError } from "./frame_error.js";
import type { AddressedView, frameUrl } from "./frame_mount.js";

/** The sandbox of a cross-origin frame, whose frame probe is a script. */
const SCRIPT_SANDBOX = "allow-same-origin allow-scripts";

/** The address that each mounted frame still loads; undefined after a load. */
const loading = new WeakMap<HTMLIFrameElement, string | undefined>();

/** The mounted frames in which a page has loaded. */
const loaded = new WeakSet<HTMLIFrameElement>();

/**
 * The address of a view's document for a page of `host`: the address that
 * `resolveUrl` accepts, with the one parameter that names the host's origin.
 */
export function hostedFrameUrl(
  frameOrigin: string,
  resolveUrl: typeof frameUrl,
) {
  return (
    frame: HTMLIFrameElement | undefined,
    view: AddressedView,
    host: string,
  ): URL => {
    if (!hostOrigin(host) || frameOrigin === host)
      throw new FrameError("origin");
    const url = resolveUrl(frame, view, frameOrigin);
    url.searchParams.set("mokly-host", host);
    return url;
  };
}

/** The `opening` of an adapter whose mounts load the address `hostedUrl`. */
export function frameOpening(
  hostedUrl: ReturnType<typeof hostedFrameUrl>,
): NonNullable<FrameAdapter["opening"]> {
  return (url, host) => {
    try {
      return {
        sandbox: SCRIPT_SANDBOX,
        src: hostedUrl(undefined, { url }, host).href,
      };
    } catch {
      // The mount rejects with the reason.
      return undefined;
    }
  };
}

/**
 * The address that a frame loads before its first mount. Only a frame that
 * entered the page with the script sandbox loads a document whose frame
 * probe can answer.
 */
function openedAddress(frame: HTMLIFrameElement): string | undefined {
  return frame.getAttribute("sandbox") === SCRIPT_SANDBOX
    ? (frame.getAttribute("src") ?? undefined)
    : undefined;
}

/**
 * Record when the frame's address has loaded. Each mount calls this before it
 * can reject, so that a later mount never waits for a `load` that has passed.
 */
export function trackFrameLoads(frame: HTMLIFrameElement): void {
  if (loading.has(frame)) return;
  loading.set(frame, openedAddress(frame));
  frame.addEventListener("load", () => {
    loading.set(frame, undefined);
    loaded.add(frame);
  });
}

/**
 * Whether a cross-origin frame still loads its first page. A mount of another
 * address in such a frame can take the `load` of that page as its own.
 */
export function loadsFirstPage(frame: HTMLIFrameElement): boolean {
  return loading.get(frame) !== undefined && !loaded.has(frame);
}

/**
 * Load `href` in the frame. A frame that still loads `href`, from its opening
 * or from an earlier mount, keeps that navigation: the `load` event does not
 * name its document, so the mount could take the `load` of the first of two
 * navigations as its own. A frame without the script sandbox has since been
 * navigated by a mount of another adapter.
 */
export function loadFrame(frame: HTMLIFrameElement, href: string): void {
  if (!frame.contentWindow) throw new FrameError("unavailable");
  if (
    loading.get(frame) === href &&
    frame.getAttribute("sandbox") === SCRIPT_SANDBOX
  )
    return;
  loading.set(frame, href);
  frame.setAttribute("sandbox", SCRIPT_SANDBOX);
  frame.contentWindow.location.replace(href);
}
