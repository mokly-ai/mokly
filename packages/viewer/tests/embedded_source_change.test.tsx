import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, render, within } from "@testing-library/react";
import { createRef } from "react";

import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import {
  MoklyViewer,
  serveLiveSource,
  type MoklyLiveViewerProps,
  type MoklyViewerHandle,
  type MoklyViewerProps,
  type ViewerError,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  DETAILS_PATH,
  editableEmbeddedServe,
  INDEX_URL,
  json,
  RENDER_PATH,
  SERVE_ORIGIN,
  type EmbeddedServe,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";
import { openPropsTab } from "./props_tab.js";

const STORED_ORIGIN = "https://stored.catalogues.example";
const viewport = "desktop" as const;

/** The stored screens of the same commit, read by the host as objects. */
/** The source props of one change; the other props stay. */
interface StoredProps {
  index: CatalogueReadModel;
  baseUrl: string;
  detail: NonNullable<MoklyViewerProps["detail"]>;
}
type SourceProps =
  StoredProps | Pick<MoklyLiveViewerProps, "index" | "live" | "transport">;

function storedSource(serve: EmbeddedServe): StoredProps {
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

function liveSource(serve: EmbeddedServe): SourceProps {
  return {
    index: INDEX_URL,
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    transport: serve.transport,
  };
}

/** A read that waits until the test opens it. */
function gate(): { promise: Promise<void>; resolve(): void } {
  let resolve!: () => void;
  const promise = new Promise<void>((open) => (resolve = open));
  return { promise, resolve };
}

/** Mount one viewer and change only its source, as a host does. */
async function mountSource(
  t: TestContext,
  serve: EmbeddedServe,
  first: SourceProps,
  onError?: (error: ViewerError) => void,
) {
  registerServeDom(t, serve);
  const ref = createRef<MoklyViewerHandle>();
  const shared = {
    ref,
    onError: (error: ViewerError) => onError?.(error),
    frameAdapter: stubFrameAdapter,
  };
  const element = (source: SourceProps, screenPath = COMPONENT_PATH) => {
    const props = { ...shared, defaultSelection: { screenPath, viewport } };
    return "live" in source ? (
      <MoklyViewer {...source} {...props} />
    ) : (
      <MoklyViewer {...source} {...props} />
    );
  };
  const view = render(element(first));
  await act(flush);
  const viewer = within(view.container);
  return {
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
    async select(screenPath: string) {
      await act(async () => {
        ref.current?.select({ screenPath });
        await flush();
      });
    },
    async change(source: SourceProps, screenPath?: string) {
      await act(async () => {
        view.rerender(element(source, screenPath));
        await flush();
      });
    },
  };
}

function renders(serve: EmbeddedServe) {
  return serve.requests
    .filter(
      ({ method, url }) => method === "POST" && url.pathname === RENDER_PATH,
    )
    .map(({ body }) => JSON.parse(String(body)) as { overrides: unknown });
}

test("stored screens that change to live screens keep the shell, the panel tab and the selection, and stay until the live index loads", async (t) => {
  const serve = editableEmbeddedServe(5);
  const stage = await mountSource(t, serve, storedSource(serve));
  const shell = stage.shell();
  act(() =>
    fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" })),
  );
  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
  const index = gate();
  serve.responses.set(INDEX_URL, async () => {
    await index.promise;
    return json(new URL(INDEX_URL), serve.index);
  });

  await stage.change(liveSource(serve));
  assert.ok(stage.shell() === shell, "The shell stays mounted");
  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);

  serve.responses.delete(INDEX_URL);
  await act(async () => {
    index.resolve();
    await flush();
  });
  assert.ok(stage.shell() === shell, "The shell stays mounted");
  assert.deepEqual(stage.frameOrigins(), [SERVE_ORIGIN]);
  assert.ok(stage.selectedTab().includes("Inspect"));
  assert.match(stage.viewer.getByRole("main").textContent, /Default/);
});

test("live screens that change to stored screens and back keep the shell, the panel tab and a prop edit, which renders again", async (t) => {
  const serve = editableEmbeddedServe(5);
  const stage = await mountSource(t, serve, liveSource(serve));
  const shell = stage.shell();
  act(() =>
    fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" })),
  );
  openPropsTab(document.body);
  await act(async () => {
    fireEvent.click(stage.viewer.getByRole("checkbox", { name: "Active" }));
    await flush();
  });
  assert.equal(renders(serve).length, 1);

  await stage.change(storedSource(serve));
  assert.ok(stage.shell() === shell, "The shell stays mounted");
  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
  assert.ok(stage.selectedTab().includes("Inspect"));
  assert.ok(stage.selectedTab().includes("Props"));

  await stage.change(liveSource(serve));
  assert.ok(stage.shell() === shell, "The shell stays mounted");
  assert.deepEqual(
    renders(serve).map(({ overrides }) => overrides),
    [
      { active: { kind: "set", value: true } },
      { active: { kind: "set", value: true } },
    ],
  );
  assert.equal(
    stage.viewer.getByRole<HTMLInputElement>("checkbox", { name: "Active" })
      .checked,
    true,
  );
});

test("a detail that the live source answers after the change to stored screens changes nothing, also when its version fails", async (t) => {
  const serve = editableEmbeddedServe(5);
  const live = serve.index.screens.find(({ path }) => path === DETAILS_PATH);
  assert.ok(live);
  live.title = "Live details";
  const errors: string[] = [];
  const stage = await mountSource(t, serve, liveSource(serve), (error) =>
    errors.push(error.code),
  );
  const late = gate();
  const detailUrl = serve.detailUrl(DETAILS_PATH);
  const answer = { ...serve.details.current[DETAILS_PATH], schemaVersion: 99 };
  serve.responses.set(detailUrl.href, async () => {
    await late.promise;
    return json(detailUrl, answer);
  });
  await stage.select(DETAILS_PATH);

  await stage.change(storedSource(serve));
  await act(async () => {
    late.resolve();
    await flush();
  });
  const main = stage.viewer.getByRole("main").textContent;
  assert.match(main, /Stored details/);
  assert.doesNotMatch(main, /Live details/);
  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
  assert.deepEqual(errors, []);
});

test("a new source moves the reader only when its defaults changed, and changed defaults alone wait for a source", async (t) => {
  const serve = editableEmbeddedServe(5);
  const stored = storedSource(serve);
  const stage = await mountSource(t, serve, stored);
  const shell = stage.shell();
  const main = () => stage.viewer.getByRole("main").textContent;
  assert.doesNotMatch(main(), /Stored details/);

  await stage.change(stored, DETAILS_PATH);
  assert.doesNotMatch(main(), /Stored details/);
  await stage.change(storedSource(serve), DETAILS_PATH);
  assert.match(main(), /Stored details/);

  await stage.select(COMPONENT_PATH);
  await stage.change(storedSource(serve), DETAILS_PATH);
  assert.doesNotMatch(main(), /Stored details/);
  assert.ok(stage.shell() === shell, "The shell stays mounted");
});

test("a removed record that the stored screens do not hold keeps the shell after live screens stop, which shows that the item is not found", async (t) => {
  const serve = editableEmbeddedServe(5);
  registerServeDom(t, serve);
  const shared = {
    frameAdapter: stubFrameAdapter,
    onSelectionChange() {},
    selection: {
      screenPath: COMPONENT_PATH,
      snapshotId: "a".repeat(64),
      view: "all",
      viewport: "desktop",
      colorScheme: "light",
      search: "",
      tags: [],
    },
  } as const;
  const view = render(<MoklyViewer {...liveSource(serve)} {...shared} />);
  await act(flush);
  await act(flush);
  const shell = view.container.querySelector("[data-mokly-shell]");
  assert.ok(shell);

  await act(async () => {
    view.rerender(<MoklyViewer {...storedSource(serve)} {...shared} />);
    await flush();
  });
  assert.ok(
    view.container.querySelector("[data-mokly-shell]") === shell,
    "The shell stays mounted",
  );
  assert.match(
    view.container.querySelector("[data-mokly-shell]")?.textContent ?? "",
    /Item not found/,
  );
});
