import type { TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render } from "@testing-library/react";
import { createRef } from "react";

import type { FrameAdapter, FrameMount } from "@mokly/frame";

import {
  MoklyViewer,
  type MoklyLiveViewerProps,
  type MoklyViewerProps,
  type MoklyViewerHandle,
  type ViewerSelection,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import { unregisterDom } from "./dom_teardown.js";
import { APP_ORIGIN, INDEX_URL, type EmbeddedServe } from "./embedded_serve.js";

/** A frame adapter whose mounts resolve at once and report nothing. */
export const stubFrameAdapter: FrameAdapter = {
  async mount() {
    return {
      dispose: () => undefined,
      highlight: async () => undefined,
      listInstanceBoundaries: async () => [],
      scrollTo: async () => undefined,
      subscribe: () => () => undefined,
      updateUsage: async () => undefined,
    };
  },
};

type UrlProps = Extract<MoklyViewerProps, { index: string | URL }>;
type ServeProps<T> = T extends UrlProps | MoklyLiveViewerProps
  ? Omit<T, "detail" | "index">
  : never;
type Options = (
  ServeProps<UrlProps & { live?: never }> | ServeProps<MoklyLiveViewerProps>
) & { index?: string | URL };

/** Give the test the page that Serve allows to read it, until the test ends. */
export function registerServeDom(t: TestContext, serve: EmbeddedServe): void {
  GlobalRegistrator.register({
    url: APP_ORIGIN,
    settings: {
      enableIframePageLoading: true,
      enableCSSFileLoading: true,
      fetch: {
        interceptor: {
          beforeAsyncRequest: async ({ request, window }) =>
            new URL(request.url).pathname.endsWith(".css")
              ? new window.Response("", {
                  headers: { "content-type": "text/css" },
                })
              : new window.Response("<!doctype html><title>Preview</title>", {
                  headers: { "content-type": "text/html" },
                }),
        },
      },
    },
  });
  const restore = serve.install();
  const prototype: object = Object.getPrototypeOf(
    Object.getPrototypeOf(document),
  );
  if (!("fonts" in prototype)) {
    const sets = new WeakMap<
      object,
      EventTarget & Pick<Set<FontFace>, "add" | "values">
    >();
    Object.defineProperty(prototype, "fonts", {
      configurable: true,
      get(this: object) {
        const known = sets.get(this);
        if (known) return known;
        const faces = new Set<FontFace>();
        const created = Object.assign(new EventTarget(), {
          add: (face: FontFace) => faces.add(face),
          values: () => faces.values(),
        });
        sets.set(this, created);
        return created;
      },
    });
  }
  t.after(async () => {
    cleanup();
    restore();
    await unregisterDom();
  });
}

/** Mount a URL-backed viewer on the page that Serve allows to read it. */
export async function renderEmbeddedServe(
  t: TestContext,
  serve: EmbeddedServe,
  options: Options,
) {
  registerServeDom(t, serve);
  const ref = createRef<MoklyViewerHandle>();
  const mounts: FrameMount[] = [];
  const adapter: FrameAdapter = {
    mount(frame, view) {
      mounts.push(view);
      return stubFrameAdapter.mount(frame, view);
    },
  };
  const element = (props: Options) =>
    props.live ? (
      <MoklyViewer
        index={INDEX_URL}
        frameAdapter={adapter}
        ref={ref}
        {...props}
      />
    ) : (
      <MoklyViewer
        index={INDEX_URL}
        detail={serve.detailUrl}
        frameAdapter={adapter}
        ref={ref}
        {...props}
      />
    );
  const view = render(element(options));
  await act(flush);
  return {
    container: view.container,
    mounts,
    async publish(
      revision = ++serve.index.revision,
      deployment = serve.index.deploymentId,
    ) {
      await act(async () => {
        serve.streams.at(-1)?.send(revision, deployment);
        await flush();
      });
    },
    async updateSelection(selection: ViewerSelection) {
      if (options.selection === undefined)
        throw new Error("This fixture needs a controlled selection");
      await act(async () => {
        view.rerender(element({ ...options, selection }));
        await flush();
      });
    },
    async select(selection: Parameters<MoklyViewerHandle["select"]>[0]) {
      await act(async () => {
        ref.current?.select(selection);
        await flush();
      });
    },
  };
}
