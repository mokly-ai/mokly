/** The navigations of cross-origin frames, which a mount must never race. */

import type { FrameAdapter, FrameOpening } from "../frame_adapter.js";
import { hostOrigin } from "../probe/values.js";

import { FrameError } from "./frame_error.js";
import type { AddressedView, frameUrl } from "./frame_mount.js";

/** The sandbox of a cross-origin frame, whose frame probe is a script. */
const SCRIPT_SANDBOX = "allow-same-origin allow-scripts";
const LIVE_SANDBOX = `${SCRIPT_SANDBOX} allow-forms`;

/** The address that each mounted frame still loads; undefined after a load. */
const loading = new WeakMap<HTMLIFrameElement, string | undefined>();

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
  return (url, host, options) => {
    try {
      return {
        sandbox: options?.live === true ? LIVE_SANDBOX : SCRIPT_SANDBOX,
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
function scriptSandbox(
  frame: HTMLIFrameElement,
): FrameOpening["sandbox"] | undefined {
  const sandbox = frame.getAttribute("sandbox");
  if (sandbox === SCRIPT_SANDBOX || sandbox === LIVE_SANDBOX) return sandbox;
}

/**
 * Record when the frame's address has loaded. Each mount calls this before it
 * can reject, so that a later mount never waits for a `load` that has passed.
 */
export function trackFrameLoads(frame: HTMLIFrameElement): void {
  if (loading.has(frame)) return;
  loading.set(
    frame,
    scriptSandbox(frame) ? (frame.getAttribute("src") ?? undefined) : undefined,
  );
  frame.addEventListener("load", () => loading.set(frame, undefined));
}

/**
 * Load `href` in the frame. A frame that still loads `href`, from its opening
 * or from an earlier mount, keeps that navigation: the `load` event does not
 * name its document, so the mount could take the `load` of the first of two
 * navigations as its own. A frame without the script sandbox has since been
 * navigated by a mount of another adapter. `stopped` tells that the browser
 * stopped the navigation, so that the frame needs it again.
 */
export function loadFrame(
  frame: HTMLIFrameElement,
  href: string,
  stopped = false,
): void {
  if (!frame.contentWindow) throw new FrameError("unavailable");
  const sandbox = scriptSandbox(frame);
  const liveOpening =
    sandbox === LIVE_SANDBOX && frame.getAttribute("src") === href;
  if (
    !stopped &&
    loading.get(frame) === href &&
    (sandbox === SCRIPT_SANDBOX || liveOpening)
  )
    return;
  loading.set(frame, href);
  frame.setAttribute("sandbox", liveOpening ? LIVE_SANDBOX : SCRIPT_SANDBOX);
  frame.contentWindow.location.replace(href);
}
