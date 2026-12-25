import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, render, within } from "@testing-library/react";

import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import {
  MoklyViewer,
  serveLiveSource,
  type MoklyViewerProps,
  type ViewerLiveStart,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  COMPONENT_PATH,
  editableEmbeddedServe,
  INDEX_URL,
  RENDER_PATH,
  SERVE_ORIGIN,
  type EmbeddedServe,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";
import { openPropsTab } from "./props_tab.js";

const STORED_ORIGIN = "https://stored.catalogues.example";

/** A Serve whose component has two boolean props, Active and Muted. */
function twoPropServe(): EmbeddedServe {
  const serve = editableEmbeddedServe(5);
  const family = serve.details.current[COMPONENT_FAMILY];
  assert.ok(family);
  family.controls = {
    active: { kind: "boolean", label: "Active" },
    muted: { kind: "boolean", label: "Muted" },
  };
  family.propSchema = {
    type: "object",
    properties: { active: { type: "boolean" }, muted: { type: "boolean" } },
    additionalProperties: false,
  };
  family.controlOrder = ["active", "muted"];
  const entry = family.entries.find(({ path }) => path === COMPONENT_PATH);
  assert.ok(entry);
  entry.props = encodeProps({ active: false, muted: false });
  return serve;
}

/** The stored screens of the Serve's catalogue, read by the host as objects. */
function stored(serve: EmbeddedServe) {
  const { live: _live, ...rest } = structuredClone(serve.index);
  const index: CatalogueReadModel = rest;
  return {
    index,
    baseUrl: STORED_ORIGIN,
    detail: (path: string) => {
      const detail: EntryDetailV6 | undefined = serve.details.current[path];
      assert.ok(detail, path);
      return { ...detail, revision: index.revision };
    },
  } satisfies Partial<MoklyViewerProps>;
}

/** Mount the stored screens with a live start whose state the test sets. */
async function mountStored(t: TestContext, serve: EmbeddedServe) {
  registerServeDom(t, serve);
  const starts: string[] = [];
  const liveStart = (state: ViewerLiveStart["state"], reason?: string) => ({
    state,
    ...(reason === undefined ? {} : { reason }),
    start: () => starts.push(state),
  });
  const shared = {
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
    frameAdapter: stubFrameAdapter,
  } as const;
  const source = stored(serve);
  const view = render(
    <MoklyViewer {...source} {...shared} liveStart={liveStart("idle")} />,
  );
  await act(flush);
  const viewer = within(view.container);
  act(() => fireEvent.click(viewer.getByRole("tab", { name: "Inspect" })));
  openPropsTab(document.body);
  const rerender = async (element: React.ReactElement) =>
    act(async () => {
      view.rerender(element);
      await flush();
    });
  return {
    viewer,
    starts,
    box: (name: string) =>
      viewer.getByRole<HTMLInputElement>("checkbox", { name }),
    async press(name: string) {
      await act(async () => {
        fireEvent.click(viewer.getByRole("checkbox", { name }));
        await flush();
      });
    },
    updating: () =>
      view.container.querySelector(".mbk-edit-status")?.textContent ?? "",
    state: (state: ViewerLiveStart["state"], reason?: string) =>
      rerender(
        <MoklyViewer
          {...source}
          {...shared}
          liveStart={liveStart(state, reason)}
        />,
      ),
    live: () =>
      rerender(
        <MoklyViewer
          index={INDEX_URL}
          live={serveLiveSource({ origin: SERVE_ORIGIN })}
          transport={serve.transport}
          {...shared}
        />,
      ),
  };
}

function renders(serve: EmbeddedServe): unknown[] {
  return serve.requests
    .filter(
      ({ method, url }) => method === "POST" && url.pathname === RENDER_PATH,
    )
    .map(
      ({ body }) =>
        (JSON.parse(String(body)) as { overrides: unknown }).overrides,
    );
}

test("the first prop edit on stored screens starts once, later edits wait, and live screens render the waiting edits together", async (t) => {
  const serve = twoPropServe();
  const stage = await mountStored(t, serve);
  assert.equal(stage.updating(), "");

  await stage.press("Active");
  assert.deepEqual(stage.starts, ["idle"]);
  assert.equal(stage.updating(), "Updating preview…");
  await stage.press("Muted");
  assert.deepEqual(
    stage.starts,
    ["idle"],
    "A quick second edit starts nothing",
  );

  await stage.state("starting");
  await stage.press("Muted");
  await stage.press("Muted");
  assert.deepEqual(stage.starts, ["idle"], "An edit during the start waits");
  assert.equal(stage.updating(), "Updating preview…");
  assert.deepEqual(renders(serve), []);
  assert.equal(stage.box("Active").checked, true);
  assert.equal(stage.box("Muted").checked, true);

  await stage.live();
  assert.deepEqual(renders(serve), [
    {
      active: { kind: "set", value: true },
      muted: { kind: "set", value: true },
    },
  ]);
  assert.equal(stage.box("Active").checked, true);
  assert.equal(stage.box("Muted").checked, true);
});

test("a failed start keeps the edit in a disabled form whose Try again starts again", async (t) => {
  const serve = twoPropServe();
  const stage = await mountStored(t, serve);
  await stage.press("Active");
  await stage.state("starting");
  await stage.state("failed");

  assert.match(
    stage.viewer.getByRole("alert").textContent,
    /Editing could not start\./,
  );
  assert.equal(stage.box("Active").checked, true);
  assert.equal(stage.box("Active").disabled, true);
  assert.equal(stage.updating(), "");
  await act(async () => {
    fireEvent.click(stage.viewer.getByRole("button", { name: "Try again" }));
    await flush();
  });
  assert.deepEqual(stage.starts, ["idle", "failed"]);
});

test("an unavailable start shows the saved props with its reason and drops the waiting edits", async (t) => {
  const serve = twoPropServe();
  const stage = await mountStored(t, serve);
  await stage.press("Active");
  await stage.state("unavailable", "Live screens resume on 1 January");

  assert.ok(stage.viewer.getByRole("heading", { name: "Saved props" }));
  assert.ok(stage.viewer.getByText("Live screens resume on 1 January"));
  assert.equal(stage.viewer.queryByRole("checkbox", { name: "Active" }), null);
  assert.equal(stage.updating(), "");

  await stage.state("idle");
  assert.equal(stage.box("Active").checked, false);
  assert.deepEqual(stage.starts, ["idle"]);
});
