import type { TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render } from "@testing-library/react";
import { createRef } from "react";

import type { FrameAdapter } from "@mokly/frame";

import {
  MoklyViewer,
  type MoklyViewerProps,
  type MoklyViewerHandle,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import { unregisterDom } from "./dom_teardown.js";
import { APP_ORIGIN, INDEX_URL, type EmbeddedServe } from "./embedded_serve.js";

const frameAdapter: FrameAdapter = {
  async mount() {
    return {
      dispose: () => undefined,
      highlight: async () => undefined,
      listInstanceBoundaries: async () => [],
      scrollTo: async () => undefined,
      subscribe: () => () => undefined,
    };
  },
};

type UrlProps = Extract<MoklyViewerProps, { index: string | URL }>;
type ServeProps<T> = T extends UrlProps ? Omit<T, "detail" | "index"> : never;
type Options = ServeProps<UrlProps> & { index?: string | URL };

/** Mount a URL-backed viewer on the page that Serve allows to read it. */
export async function renderEmbeddedServe(
  t: TestContext,
  serve: EmbeddedServe,
  options: Options,
) {
  GlobalRegistrator.register({
    url: APP_ORIGIN,
    settings: {
      enableIframePageLoading: true,
      fetch: {
        interceptor: {
          beforeAsyncRequest: async ({ window }) =>
            new window.Response("<!doctype html><title>Preview</title>", {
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
    const sets = new WeakMap<object, EventTarget>();
    Object.defineProperty(prototype, "fonts", {
      configurable: true,
      get(this: object) {
        const known = sets.get(this);
        if (known) return known;
        const created = new EventTarget();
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
  const ref = createRef<MoklyViewerHandle>();
  const view = render(
    <MoklyViewer
      index={INDEX_URL}
      detail={serve.detailUrl}
      frameAdapter={frameAdapter}
      ref={ref}
      {...options}
    />,
  );
  await act(flush);
  return {
    container: view.container,
    async select(selection: Parameters<MoklyViewerHandle["select"]>[0]) {
      await act(async () => {
        ref.current?.select(selection);
        await flush();
      });
    },
  };
}
