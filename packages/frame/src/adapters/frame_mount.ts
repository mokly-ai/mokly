import { RENDERS_PATH, RENDER_ID, currentDocumentRoute } from "@mokly/model";

import { propertyOf } from "../dom_methods.js";
import type { FrameErrorCode, FrameMount } from "../frame_adapter.js";
import { origin } from "../probe/values.js";

import { FrameError } from "./frame_error.js";
import { localFrameAccess } from "./same_origin_access.js";
import { sameFrameResource } from "./same_origin_identity.js";

/** The address of a mount, with or without the rest of its view. */
export type AddressedView = Partial<FrameMount> & Pick<FrameMount, "url">;

/** The built-in mount that owns a frame. */
interface FrameOwner {
  dispose(): void;
  /** Hears the end of the mount, with the code of the end. */
  ended?: (code: FrameErrorCode) => void;
  /** Hears after `ended` that the frame needs a new document and mount. */
  remount?: () => void;
}

/** What a mount does when the browser keeps the host page and shows it again. */
interface KeptPage {
  leave?(): void;
  back(): void;
}

const mounts = new WeakMap<HTMLIFrameElement, FrameOwner>();

/**
 * Watch the built-in mount that owns the frame now. `end` hears the end of
 * that mount at once, before the work that the end rejects settles. After a
 * `timeout`, which leaves a failed frame, and after an end that came with a
 * hidden host page, `end` hears `disposed` at the next load.
 * `remount` hears each later load of the assigned document while no built-in
 * mount owns the frame. It also hears that the frame is empty after a mount
 * whose page answers no more ended, because the host page returned from the
 * browser's cache. The abort of `signal` stops both.
 */
export function watchSameOriginRemount(
  frame: HTMLIFrameElement,
  url: URL,
  signal: AbortSignal,
  end: (code: FrameErrorCode) => void,
  remount: () => void,
): void {
  const owner = mounts.get(frame);
  if (!owner) return;
  let ended = false;
  const finish = (code: FrameErrorCode) => {
    if (ended || signal.aborted) return;
    ended = code !== "timeout";
    end(code);
  };
  owner.ended = finish;
  owner.remount = () => {
    if (signal.aborted) return;
    // An address with a fragment would stay in the document that answers no
    // more, so the frame leaves that document first.
    frame.addEventListener("load", remount, { once: true, signal });
    frame.contentWindow?.location.replace("about:blank");
  };
  frame.addEventListener(
    "load",
    () => {
      if (mounts.has(frame)) return;
      finish("disposed");
      if (needsSameOriginRemount(frame, url)) remount();
    },
    { signal },
  );
}

function needsSameOriginRemount(frame: HTMLIFrameElement, url: URL): boolean {
  if (mounts.has(frame)) return false;
  try {
    const doc = localFrameAccess(frame).document();
    return doc !== null && sameFrameResource(propertyOf(doc, "URL"), url);
  } catch {
    return false;
  }
}

/**
 * One owner per immediate frame, including replacements across adapter kinds.
 * It disposes of the mount when the browser drops the host page, and the
 * watch of the mount hears nothing of this end. A host page that the browser
 * keeps in its cache can return with the frame's page, its markers and its
 * mount, so the mount stays, and `kept` hears that the page leaves and that it
 * is back.
 * Each mount calls the returned release once, from its `dispose`, the one
 * place that every end of the mount passes. `again` asks the watch for a new
 * mount.
 */
export function ownFrame(
  frame: HTMLIFrameElement,
  dispose: () => void,
  kept?: KeptPage,
): (code?: FrameErrorCode, again?: boolean) => void {
  mounts.get(frame)?.dispose();
  const owner: FrameOwner = { dispose };
  mounts.set(frame, owner);
  const win = frame.ownerDocument?.defaultView;
  const hide = (event: PageTransitionEvent) => {
    if (event.persisted) {
      kept?.leave?.();
      return;
    }
    delete owner.ended;
    dispose();
  };
  const show = (event: PageTransitionEvent) => {
    if (event.persisted) kept?.back();
  };
  win?.addEventListener("pagehide", hide);
  win?.addEventListener("pageshow", show);
  return (code = "disposed", again = false) => {
    win?.removeEventListener("pagehide", hide);
    win?.removeEventListener("pageshow", show);
    if (mounts.get(frame) === owner) mounts.delete(frame);
    owner.ended?.(code);
    if (again) owner.remount?.();
  };
}

export function frameUrl(
  frame: HTMLIFrameElement | undefined,
  view: AddressedView,
  expectedOrigin: string,
): URL {
  return validatedFrameUrl(frame, view, expectedOrigin, (pathname) => {
    const route = currentDocumentRoute(pathname);
    return route !== undefined;
  });
}

/**
 * Confine a private live preview mount to one render bundle: a document below
 * one opaque render id under the renders prefix. Serve authenticates the id.
 */
export function temporaryFrameUrl(
  frame: HTMLIFrameElement | undefined,
  view: AddressedView,
  expectedOrigin: string,
): URL {
  return validatedFrameUrl(frame, view, expectedOrigin, (pathname) => {
    const prefix = `/${RENDERS_PATH}/`;
    if (!pathname.startsWith(prefix)) return false;
    const [id = "", ...document] = pathname.slice(prefix.length).split("/");
    return RENDER_ID.test(id) && document.length > 0;
  });
}

function validatedFrameUrl(
  frame: HTMLIFrameElement | undefined,
  view: AddressedView,
  expectedOrigin: string,
  allowedPath: (pathname: string) => boolean,
): URL {
  const url = new URL(view.url.href);
  if (
    !origin(expectedOrigin) ||
    url.origin !== expectedOrigin ||
    url.username ||
    url.password ||
    frame?.hasAttribute("srcdoc")
  )
    throw new FrameError("origin");
  let pathname: string, fragment: string;
  try {
    pathname = decodeURIComponent(url.pathname);
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    throw new FrameError("origin");
  }
  if (
    !allowedPath(pathname) ||
    !/\.html?$/.test(pathname) ||
    pathname
      .split("/")
      .slice(2)
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /[\\?#]/.test(part) ||
          [...part].some((character) => character.charCodeAt(0) < 32),
      ) ||
    /%2f|%5c/i.test(url.pathname) ||
    (fragment && !/^[A-Za-z][A-Za-z0-9_:.-]{0,255}$/.test(fragment)) ||
    url.search.length > 2048
  )
    throw new FrameError("origin");
  return url;
}

/** Cancel an owned built-in mount even before its promise resolves. */
export function cancelFrameMount(frame: HTMLIFrameElement): void {
  mounts.get(frame)?.dispose();
}
