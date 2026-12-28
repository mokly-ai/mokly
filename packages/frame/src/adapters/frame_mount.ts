import { RENDERS_PATH, RENDER_ID, currentDocumentRoute } from "@mokly/model";

import { propertyOf } from "../dom_methods.js";
import type { FrameMount } from "../frame_adapter.js";
import { origin } from "../probe/values.js";

import { FrameError } from "./frame_error.js";
import { localFrameAccess } from "./same_origin_access.js";
import { sameFrameResource } from "./same_origin_identity.js";

/** The address of a mount, with or without the rest of its view. */
export type AddressedView = Partial<FrameMount> & Pick<FrameMount, "url">;

const mounts = new WeakMap<HTMLIFrameElement, () => void>();

/** Watch for recovery after a built-in mount loses its assigned document. */
export function watchSameOriginRemount(
  frame: HTMLIFrameElement,
  url: URL,
  signal: AbortSignal,
  end: () => void,
  remount: () => void,
): void {
  if (!mounts.has(frame)) return;
  let ended = false;
  frame.addEventListener(
    "load",
    () => {
      if (mounts.has(frame)) return;
      if (!ended) {
        ended = true;
        end();
      }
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

/** One owner per immediate frame, including replacements across adapter kinds. */
export function ownFrame(
  frame: HTMLIFrameElement,
  dispose: () => void,
): () => void {
  mounts.get(frame)?.();
  mounts.set(frame, dispose);
  return () => {
    if (mounts.get(frame) === dispose) mounts.delete(frame);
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
  mounts.get(frame)?.();
}
