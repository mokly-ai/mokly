import { appendFileSync } from "node:fs";

import type { ElectronApplication, Frame, Page } from "@playwright/test";

declare global {
  interface Window {
    /** Hands one entry of the frame record to the test; see `recordFrames`. */
    __mkcFrameRecord?(entry: object): Promise<void>;
  }
}

const binding = "__mkcFrameRecord" satisfies keyof Window;

/** How many characters of one message the record keeps. */
const keptCharacters = 400;

/** The first error that stopped a line of each frame record, by its file. */
const recordErrors = new Map<string, string>();

/** The first error that stopped a line of each frame record, by its file. */
export function frameRecordErrors(): ReadonlyMap<string, string> {
  return recordErrors;
}

/**
 * Write the frame events of each later document of the application to
 * `file`, one JSON line each, so that a frame whose state becomes `error`
 * shows the path that it took. The viewer catches a mount rejection and
 * keeps only the state, so the record holds no code of the rejection.
 *
 * - `"in":"window"`: each document of the window, with its address without
 *   the fragment, each frame element that it adds or removes, each `load`
 *   event of a frame, each change of a frame's state, sandbox or source, and
 *   each message from a frame that arrives in the window.
 * - `"in":"frame"`: each document of a frame, with its address and its
 *   response status, and each message from the window that arrives in it.
 * - `"in":"playwright"`: each navigation of a frame, also of a document
 *   that runs no script.
 *
 * A message line records an arrival, so a message that Chromium drops leaves
 * no line. The handshake posts `hello` at the `load` of a frame and gives the
 * reply five seconds, so `error` five seconds after `load` with no `ready`
 * line shows a post that got no reply.
 *
 * A failure of the record, in its setup or in a callback, never ends the
 * test or replaces its error. It warns once, and `frameRecordErrors` keeps
 * the first one.
 */
export async function recordFrames(
  electron: ElectronApplication,
  file: string,
): Promise<void> {
  const failed = (error: unknown) => {
    if (recordErrors.has(file)) return;
    recordErrors.set(file, String(error));
    console.error(`The frame record ${file} misses lines: ${String(error)}`);
  };
  // Each callback of the record runs through this guard, also a callback
  // that returns a promise.
  const guarded =
    <Args extends unknown[]>(callback: (...args: Args) => unknown) =>
    (...args: Args): void => {
      try {
        const result = callback(...args);
        if (result instanceof Promise) void result.catch(failed);
      } catch (error) {
        failed(error);
      }
    };
  const write = (entry: object) =>
    appendFileSync(file, JSON.stringify(entry) + "\n");
  const navigated = guarded((frame: Frame) => {
    if (frame.parentFrame())
      write({
        at: new Date().toISOString(),
        in: "playwright",
        event: "navigated",
        url: frame.url(),
      });
  });
  try {
    for (const page of electron.windows()) page.on("framenavigated", navigated);
    electron.on(
      "window",
      guarded((page: Page) => page.on("framenavigated", navigated)),
    );
    const context = electron.context();
    await context.exposeBinding(
      binding,
      guarded((_source: unknown, entry: object) => write(entry)),
    );
    await context.addInitScript(observeFrames, keptCharacters);
  } catch (error) {
    failed(error);
  }
}

/** Runs in each document before its own scripts, as `recordFrames` says. */
function observeFrames(kept: number): void {
  const write = (entry: object) => {
    const time = performance.timeOrigin + performance.now();
    void window
      .__mkcFrameRecord?.({ at: new Date(time).toISOString(), ...entry })
      .catch(() => undefined);
  };
  const message = (event: MessageEvent<unknown>) => {
    const data =
      typeof event.data === "string" ? event.data : `(${typeof event.data})`;
    return data.length > kept
      ? { origin: event.origin, data: data.slice(0, kept), length: data.length }
      : { origin: event.origin, data };
  };
  if (window.parent !== window) {
    const url = location.href;
    const [navigation] = performance.getEntriesByType("navigation");
    const status =
      navigation instanceof PerformanceNavigationTiming
        ? navigation.responseStatus
        : null;
    write({ in: "frame", event: "document", url, status });
    window.addEventListener("message", (event) => {
      if (event.source === window.parent)
        write({ in: "frame", event: "message", url, ...message(event) });
    });
    return;
  }
  // Each frame element gets the next number when the record first sees it.
  const ids = new WeakMap<HTMLIFrameElement, number>();
  let count = 0;
  const frame = (element: HTMLIFrameElement) => {
    if (!ids.has(element)) ids.set(element, ++count);
    return { frame: ids.get(element), title: element.title };
  };
  const frames = (node: Node): HTMLIFrameElement[] =>
    node instanceof HTMLIFrameElement
      ? [node]
      : node instanceof Element
        ? [...node.querySelectorAll("iframe")]
        : [];
  // The fragment of a window address can hold a desktop grant.
  const [address] = location.href.split("#");
  write({ in: "window", event: "document", url: address });
  document.addEventListener(
    "load",
    (event) => {
      if (event.target instanceof HTMLIFrameElement)
        write({ in: "window", event: "load", ...frame(event.target) });
    },
    true,
  );
  window.addEventListener("message", (event) => {
    if (event.source === window) return;
    const sender = [...document.querySelectorAll("iframe")].find(
      (element) => element.contentWindow === event.source,
    );
    const from = sender ? frame(sender) : { frame: null };
    write({ in: "window", event: "message", ...from, ...message(event) });
  });
  new MutationObserver((changes) => {
    for (const change of changes) {
      const { attributeName: name, oldValue: previous, target } = change;
      if (name && target instanceof HTMLIFrameElement)
        write({
          in: "window",
          event: "attribute",
          ...frame(target),
          name,
          value: target.getAttribute(name),
          previous,
        });
      for (const element of [...change.addedNodes].flatMap(frames))
        write({
          in: "window",
          event: "added",
          ...frame(element),
          state: element.getAttribute("data-mokly-frame-state"),
          src: element.getAttribute("src"),
        });
      for (const element of [...change.removedNodes].flatMap(frames))
        write({ in: "window", event: "removed", ...frame(element) });
    }
  }).observe(document, {
    attributeFilter: ["data-mokly-frame-state", "sandbox", "src"],
    attributeOldValue: true,
    childList: true,
    subtree: true,
  });
}
