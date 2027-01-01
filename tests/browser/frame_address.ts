/**
 * The address of a frame's document as a test names it. A live frame of
 * Browse loads its document from another origin with a `mokly-host` query,
 * under the live screens contract, so a test that names the document by its
 * path reads the address without that query. Every other part of the
 * address stays: the origin, each other query value, and the fragment.
 */

import { expect, type Locator } from "@playwright/test";

/** The sandbox of a live frame, under the live screen frames contract. */
export const LIVE_SANDBOX = "allow-same-origin allow-scripts allow-forms";

/** The query value that a live frame's address adds for its host. */
const HOST_QUERY = "mokly-host";

/** `href` without the `mokly-host` query value of a live frame. */
export function withoutHost(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!url.searchParams.has(HOST_QUERY)) return href;
  url.searchParams.delete(HOST_QUERY);
  return url.href.replace(/\?(?=#|$)/u, "");
}

/**
 * A route matcher for `pattern`, a Playwright glob or a regular expression,
 * that tests the request's address without the `mokly-host` query value, so
 * it holds a static and a live frame's document alike.
 */
export function anyHost(pattern: string | RegExp): (url: URL) => boolean {
  const expression =
    typeof pattern === "string" ? globExpression(pattern) : pattern;
  return (url) => {
    expression.lastIndex = 0;
    return expression.test(withoutHost(url.href));
  };
}

/**
 * The address of the document that `frame` shows, without the `mokly-host`
 * query value: its window's address when the test can read it, else its
 * `src`.
 */
export async function frameAddress(frame: Locator): Promise<string> {
  const href = await frame.evaluate((element: HTMLIFrameElement) => {
    try {
      return element.contentWindow?.location.href ?? element.src;
    } catch {
      return element.src;
    }
  });
  return withoutHost(href);
}

/**
 * The address and the ready state of the document that `frame` shows, on
 * any origin, or `null` while the frame has no document.
 */
export async function frameDocumentState(
  frame: Locator,
): Promise<{ readyState: string; url: string } | null> {
  const content = await (await frame.elementHandle())?.contentFrame();
  if (!content) return null;
  try {
    const state = await content.evaluate(() => ({
      readyState: document.readyState,
      url: document.URL,
    }));
    return { ...state, url: withoutHost(state.url) };
  } catch {
    return null;
  }
}

/**
 * Run `run` in the document that `frame` shows, on any origin, as a script of
 * that document. It fails while the frame has no document.
 */
export async function inFrame<Result, Arg>(
  frame: Locator,
  run: (arg: Arg) => Result | Promise<Result>,
  arg: Arg,
): Promise<Result> {
  const content = await (await frame.elementHandle())?.contentFrame();
  if (!content) throw new Error("The frame has no document");
  // Playwright types the argument through its serialization, which a
  // generic argument cannot name.
  return content.evaluate(run as never, arg) as Promise<Result>;
}

/**
 * Wait until the live runtime of `frame` has replaced its static body, when
 * the frame runs live: its element's address holds the `mokly-host` query
 * and its sandbox is the live sandbox. A static frame needs no wait. A test
 * that changes the page first waits, because the replacement drops such a
 * change of the static body.
 */
export async function untilLive(frame: Locator): Promise<void> {
  const live = await frame.evaluate(
    (element: HTMLIFrameElement, sandbox) =>
      element.getAttribute("sandbox") === sandbox &&
      new URL(element.src, location.href).searchParams.has("mokly-host"),
    LIVE_SANDBOX,
  );
  if (!live) return;
  await expect
    .poll(() =>
      inFrame(
        frame,
        () =>
          Object.keys(document.body).some((key) =>
            key.startsWith("_reactListening"),
          ),
        undefined,
      ).catch(() => false),
    )
    .toBe(true);
}

/** The regular expression of a Playwright URL glob. */
function globExpression(glob: string): RegExp {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index]!;
    if (char === "*" && glob[index + 1] === "*") {
      source += ".*";
      index += 1;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "\\?";
    else if (char === "{") source += "(";
    else if (char === "}") source += ")";
    else if (char === "," && source.includes("(")) source += "|";
    else source += char.replace(/[.+^$|[\]()\\/]/gu, "\\$&");
  }
  return new RegExp(`^${source}$`, "u");
}
