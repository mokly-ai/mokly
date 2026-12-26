import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, render, within } from "@testing-library/react";
import { createRef } from "react";

import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import {
  MoklyViewer,
  serveLiveSource,
  type MoklyLiveViewerProps,
  type MoklyViewerHandle,
  type MoklyViewerProps,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  DETAILS_PATH,
  INDEX_URL,
  RENDER_PATH,
  SERVE_ORIGIN,
  type EmbeddedServe,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";

export const STORED_ORIGIN = "https://stored.catalogues.example";

interface StoredProps {
  index: CatalogueReadModel;
  baseUrl: string;
  detail: NonNullable<MoklyViewerProps["detail"]>;
}

type SourceProps =
  StoredProps | Pick<MoklyLiveViewerProps, "index" | "live" | "transport">;

type HostProps = Pick<
  MoklyViewerProps,
  "liveStart" | "onError" | "onSourceChange" | "sourceTag"
>;

export function storedSource(serve: EmbeddedServe): StoredProps {
  const { live: _live, ...live } = structuredClone(serve.index);
  const index: CatalogueReadModel = {
    ...live,
    deploymentId: "5".repeat(64),
    screens: live.screens.map((screen) =>
      screen.path === DETAILS_PATH
        ? { ...screen, title: "Stored details" }
        : screen,
    ),
  };
  return {
    index,
    baseUrl: STORED_ORIGIN,
    detail: (path) => {
      const detail: EntryDetailV6 | undefined = serve.details.current[path];
      assert.ok(detail, path);
      return { ...detail, revision: index.revision };
    },
  };
}

export function liveSource(serve: EmbeddedServe): SourceProps {
  return {
    index: INDEX_URL,
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    transport: serve.transport,
  };
}

export function gate(): { promise: Promise<void>; resolve(): void } {
  let resolve!: () => void;
  const promise = new Promise<void>((open) => (resolve = open));
  return { promise, resolve };
}

export async function mountSource(
  t: TestContext,
  serve: EmbeddedServe,
  first: SourceProps,
  host: HostProps = {},
) {
  registerServeDom(t, serve);
  const ref = createRef<MoklyViewerHandle>();
  const element = (
    source: SourceProps,
    screenPath = COMPONENT_PATH,
    props = host,
  ) => (
    <MoklyViewer
      {...source}
      {...props}
      defaultSelection={{ screenPath, viewport: "desktop" }}
      frameAdapter={stubFrameAdapter}
      ref={ref}
    />
  );
  const view = render(element(first));
  await act(flush);
  const viewer = within(view.container);
  return {
    container: view.container,
    viewer,
    shell: () => view.container.querySelector("[data-mokly-shell]"),
    frameOrigins: () => [
      ...new Set(
        [...view.container.querySelectorAll("iframe")]
          .filter((frame) => !frame.closest("[hidden]") && frame.src)
          .map((frame) => new URL(frame.src).origin),
      ),
    ],
    selectedTab: () =>
      viewer
        .getAllByRole("tab", { selected: true })
        .map((tab) => tab.getAttribute("aria-label") ?? tab.textContent),
    async select(
      selection: string | Parameters<MoklyViewerHandle["select"]>[0],
    ) {
      await act(async () => {
        ref.current?.select(
          typeof selection === "string" ? { screenPath: selection } : selection,
        );
        await flush();
      });
    },
    async change(source: SourceProps, screenPath?: string, props = host) {
      await act(async () => {
        view.rerender(element(source, screenPath, props));
        await flush();
      });
    },
  };
}

export function renders(serve: EmbeddedServe) {
  return serve.requests
    .filter(
      ({ method, url }) => method === "POST" && url.pathname === RENDER_PATH,
    )
    .map(({ body }) => JSON.parse(String(body)) as { overrides: unknown });
}
