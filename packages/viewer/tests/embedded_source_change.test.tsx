import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import { MoklyViewer, type ViewerSourceChange } from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  COMPONENT_FAMILY,
  DETAILS_PATH,
  editableEmbeddedServe,
  INDEX_URL,
  json,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";
import {
  gate,
  liveSource,
  mountSource,
  renders,
  storedSource,
  STORED_ORIGIN,
} from "./embedded_source_fixture.js";
import { openPropsTab } from "./props_tab.js";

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
  const stage = await mountSource(t, serve, liveSource(serve), {
    onError: (error) => errors.push(error.code),
  });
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

for (const failedRead of ["index", "detail"] as const)
  test(`a failed candidate ${failedRead} keeps the stored stage and the waiting edit`, async (t) => {
    const serve = editableEmbeddedServe(5);
    const stored = storedSource(serve);
    const errors: string[] = [];
    let starts = 0;
    const start = () => starts++;
    const onSourceChange = (event: ViewerSourceChange) => {
      if (event.kind === "failed") errors.push(event.error.code);
    };
    const stage = await mountSource(t, serve, stored, {
      liveStart: { state: "idle", start },
      onSourceChange,
    });
    const shell = stage.shell();
    const active = () =>
      stage.viewer.getByRole<HTMLInputElement>("checkbox", { name: "Active" });
    await act(async () => {
      fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" }));
      await flush();
    });
    openPropsTab(stage.container);
    fireEvent.click(active());
    assert.equal(starts, 1);
    const url =
      failedRead === "index"
        ? new URL(INDEX_URL)
        : serve.detailUrl(COMPONENT_FAMILY);
    const read = gate();
    serve.responses.set(url.href, async () => {
      await read.promise;
      return reply(url, 503);
    });

    await stage.change(liveSource(serve), undefined, {
      liveStart: { state: "starting", start },
      onSourceChange,
    });
    assert.equal(active().checked, true);
    assert.match(stage.container.textContent, /Updating preview/);
    await act(async () => {
      read.resolve();
      await flush();
    });
    assert.deepEqual(errors, ["catalogue"]);
    assert.ok(stage.shell() === shell);
    assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
    assert.equal(serve.streams.length, 0);

    await stage.change(stored, undefined, {
      liveStart: { state: "failed", start },
      onSourceChange,
    });
    assert.equal(active().checked, true);
    assert.equal(active().disabled, true);
    fireEvent.click(stage.viewer.getByRole("button", { name: "Try again" }));
    assert.equal(starts, 2);
    serve.responses.delete(url.href);
    await stage.change(liveSource(serve), undefined, {
      liveStart: { state: "starting", start },
      onSourceChange,
    });
    assert.deepEqual(stage.frameOrigins(), [SERVE_ORIGIN]);
    assert.deepEqual(
      renders(serve).map(({ overrides }) => overrides),
      [{ active: { kind: "set", value: true } }],
    );
  });

test("navigation during handoff keeps the newer stored route until its live details arrive", async (t) => {
  const serve = editableEmbeddedServe(5);
  const stage = await mountSource(t, serve, storedSource(serve));
  const earlier = gate();
  const later = gate();
  const firstUrl = serve.detailUrl(COMPONENT_FAMILY);
  const nextUrl = serve.detailUrl(DETAILS_PATH);
  serve.responses.set(firstUrl.href, async () => {
    await earlier.promise;
    return json(firstUrl, {
      ...serve.details.current[COMPONENT_FAMILY],
      revision: 5,
    });
  });
  serve.responses.set(nextUrl.href, async () => {
    await later.promise;
    return json(nextUrl, {
      ...serve.details.current[DETAILS_PATH],
      revision: 5,
    });
  });
  await stage.change(liveSource(serve));
  assert.ok(serve.reads.some(({ url }) => url.href === firstUrl.href));
  await stage.select(DETAILS_PATH);
  await act(async () => {
    earlier.resolve();
    await flush();
  });

  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
  assert.match(stage.viewer.getByRole("main").textContent, /Stored details/);
  await act(async () => {
    later.resolve();
    await flush();
  });
  assert.deepEqual(stage.frameOrigins(), [SERVE_ORIGIN]);
  assert.doesNotMatch(
    stage.viewer.getByRole("main").textContent,
    /Stored details/,
  );
});
