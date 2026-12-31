/**
 * The standalone shell of the switch tests with an adapter whose mounts wait
 * for the test, for the tests of the standby. Each mount records the usage
 * with which it mounted, the usage updates, its listeners and its disposal,
 * and the test can send its events. An `opening` makes the adapter open
 * each frame as an adapter of another origin does, and records each live
 * opening in `liveOpenings`. `updateUsage: false`
 * gives mounts without that method. Each mount records the canvas input
 * that it asked for and the canvas settings that result from its later
 * `canvasScroll` and `canvasKeys` calls. As the built-in adapters do, a
 * mount that still waits rejects with `disposed` when its signal aborts,
 * unless `lateResults` lets it settle later, as an adapter that does not
 * hear the signal does.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { fireEvent } from "@testing-library/react";

import type {
  FrameAdapter,
  FrameEvent,
  FrameOpening,
  MountedFrame,
} from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { flush } from "./data_fakes.js";
import { renderSwitchShell } from "./screen_switch_fixture.js";

const DOCUMENTS = "https://catalogue.test/static/mokly-generated";

/** The document of the entry at `path` in `viewport`. */
export const page = (path: string, viewport = "desktop") =>
  `${DOCUMENTS}/${path}/index.${viewport}.html`;

/** One mount of the adapter, which waits for the test. */
export interface StandbyMount {
  frame: HTMLIFrameElement;
  url: string;
  usage: CatalogueUsage;
  /** The mount's own receiver, as the adapter calls it for each event. */
  send(event: FrameEvent): void;
  updates: CatalogueUsage[];
  /** Whether the mount asked for canvas input. */
  canvasInput: boolean;
  /** The canvas settings of the mount, after each later change. */
  canvas: { canvasScroll?: boolean; canvasKeys?: readonly string[] };
  /** The names of the mounted document's methods that the shell called. */
  calls: string[];
  listeners: number;
  disposed: boolean;
  aborted(): boolean;
  resolve(): void;
  reject(error: Error): void;
}

/** An adapter whose mounts wait for the test. */
export function standbyAdapter(
  options: {
    lateResults?: boolean;
    opening?: boolean;
    updateUsage?: boolean;
  } = {},
) {
  const mounts: StandbyMount[] = [];
  const openings: string[] = [];
  const liveOpenings: string[] = [];
  const opening: NonNullable<FrameAdapter["opening"]> = (
    url,
    _host,
    live,
  ): FrameOpening => {
    openings.push(url.href);
    if (live?.live) liveOpenings.push(url.href);
    return {
      sandbox: live?.live
        ? "allow-same-origin allow-scripts allow-forms"
        : "allow-same-origin allow-scripts",
      src: `${url.href}?mokly-host=https%3A%2F%2Fcatalogue.test`,
    };
  };
  const adapter: FrameAdapter = {
    ...(options.opening ? { opening } : {}),
    mount: (frame, view) =>
      new Promise((resolve, reject) => {
        if (!options.lateResults)
          view.signal?.addEventListener(
            "abort",
            () => reject(new FrameError("disposed")),
            { once: true },
          );
        const mount: StandbyMount = {
          frame,
          url: view.url.href,
          usage: view.usage,
          send: (event) => view.onEvent?.(event),
          updates: [],
          canvasInput: view.canvasInput ?? false,
          canvas: {
            ...(view.canvasScroll === undefined
              ? {}
              : { canvasScroll: view.canvasScroll }),
            ...(view.canvasKeys === undefined
              ? {}
              : { canvasKeys: view.canvasKeys }),
          },
          calls: [],
          listeners: 0,
          disposed: false,
          aborted: () => view.signal?.aborted ?? false,
          reject,
          resolve: () =>
            resolve({
              dispose: () => {
                mount.disposed = true;
              },
              highlight: async () => void mount.calls.push("highlight"),
              listInstanceBoundaries: async () => {
                mount.calls.push("listInstanceBoundaries");
                return [];
              },
              scrollTo: async () => void mount.calls.push("scrollTo"),
              inspect: async () => void mount.calls.push("inspect"),
              listElements: async () => {
                mount.calls.push("listElements");
                return { layers: [], places: [] };
              },
              pickElements: async () => void mount.calls.push("pickElements"),
              canvasScroll: async (forward) => {
                mount.calls.push("canvasScroll");
                mount.canvas = { ...mount.canvas, canvasScroll: forward };
              },
              startLive: async () => void mount.calls.push("startLive"),
              canvasKeys: async (keys) => {
                mount.calls.push("canvasKeys");
                mount.canvas = { ...mount.canvas, canvasKeys: keys };
              },
              subscribe: (listener) => {
                // The mount's own receiver is adopted, not added again.
                if (listener !== view.onEvent) mount.listeners += 1;
                return () => undefined;
              },
              ...(options.updateUsage === false
                ? {}
                : {
                    updateUsage: async (usage: CatalogueUsage) => {
                      mount.updates.push(usage);
                    },
                  }),
            } satisfies MountedFrame),
        };
        mounts.push(mount);
      }),
  };
  return { adapter, liveOpenings, mounts, openings };
}

/** Whether `element` is a standby: no input, no focus, no name, no state. */
export function isStandby(element: HTMLIFrameElement): boolean {
  return (
    element.getAttribute("aria-hidden") === "true" &&
    element.hasAttribute("inert") &&
    element.tabIndex === -1 &&
    !element.hasAttribute("title") &&
    !element.hasAttribute("aria-busy") &&
    element.getAttributeNames().every((name) => !name.startsWith("data-"))
  );
}

/**
 * The switch shell on home with the standby adapter, whose home page has
 * painted, unless `painted` is false. `withheld` names the entries whose
 * details load at the click.
 */
export async function standbyShell(
  t: TestContext,
  options: Parameters<typeof standbyAdapter>[0] & { painted?: boolean } & Omit<
      Parameters<typeof renderSwitchShell>[1] & object,
      "adapter"
    > = {},
) {
  const {
    lateResults,
    opening,
    painted = true,
    updateUsage,
    ...shellOptions
  } = options;
  const { adapter, liveOpenings, mounts, openings } = standbyAdapter({
    ...(lateResults === undefined ? {} : { lateResults }),
    ...(opening === undefined ? {} : { opening }),
    ...(updateUsage === undefined ? {} : { updateUsage }),
  });
  const shell = await renderSwitchShell(t, {
    adapter,
    animationFrames: true,
    ...shellOptions,
  });
  /** The newest mount of the document of `path`. */
  const mountOf = (path: string, viewport?: string) => {
    const mount = mounts.findLast(({ url }) => url === page(path, viewport));
    assert.ok(mount, `No mount of ${path}`);
    return mount;
  };
  /** The first link to the entry at `path`. */
  const link = (path: string) => {
    const found = shell.container.querySelector(`a[href="/view/${path}/"]`);
    assert.ok(found, `No link to ${path}`);
    return found;
  };
  /** Answer the newest mount of `path`, and let two animation frames pass. */
  const paint = async (path: string) => {
    await shell.step(() => mountOf(path).resolve());
    await shell.step(flush);
    await shell.nextFrame();
    await shell.nextFrame();
  };
  if (painted) await paint("product/browse/home");
  return {
    ...shell,
    liveOpenings,
    mounts,
    openings,
    link,
    mountOf,
    paint,
    /** Press the link to `path` with a pointer, as the start of a click. */
    press: (path: string, init: PointerEventInit = {}) =>
      shell.step(() => {
        fireEvent.pointerDown(link(path), { button: 0, ...init });
      }),
    /** How many mounts loaded the desktop document of `path`. */
    loads: (path: string) =>
      mounts.filter(({ url }) => url === page(path)).length,
    /** Every desktop frame element that the shell finds as a live frame. */
    liveFrames: () => [
      ...shell.container.querySelectorAll<HTMLIFrameElement>(
        'iframe[data-mokly-frame-state][data-workspace-frame="desktop"]',
      ),
    ],
  };
}
