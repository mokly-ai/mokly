import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { ViewerSourceChange } from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  DETAILS_PATH,
  editableEmbeddedServe,
  INDEX_URL,
  json,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import {
  gate,
  liveSource,
  mountSource,
  renders,
  storedSource,
  STORED_ORIGIN,
} from "./embedded_source_fixture.js";
import { openPropsTab } from "./props_tab.js";

for (const failedRead of ["index", "detail", "rejected detail"] as const)
  test(`a failed candidate ${failedRead} keeps the stored stage and the waiting edit`, async (t) => {
    const serve = editableEmbeddedServe(5);
    const stored = storedSource(serve);
    const errors: [string, boolean][] = [];
    let starts = 0;
    const start = () => starts++;
    const onSourceChange = (event: ViewerSourceChange) => {
      if (event.kind === "failed")
        errors.push([event.error.code, event.retained]);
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
      return failedRead === "rejected detail"
        ? json(url, {
            ...serve.details.current[COMPONENT_FAMILY],
            revision: 5,
            identity: { ...serve.index.identity, title: "Another catalogue" },
          })
        : reply(url, 503);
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
    assert.deepEqual(errors, [["catalogue", true]]);
    assert.equal(serve.reads.filter(({ kind }) => kind === "index").length, 1);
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

for (const shellRead of ["succeeds", "fails"])
  test(`a stored replacement keeps the shell after a detail transport failure when its own read ${shellRead}`, async (t) => {
    const serve = editableEmbeddedServe(5);
    const events: ViewerSourceChange[] = [];
    const stage = await mountSource(t, serve, storedSource(serve), {
      onSourceChange: (event) => events.push(event),
    });
    await stage.select(DETAILS_PATH);
    fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" }));
    const shell = stage.shell();
    assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
    const url = serve.detailUrl(DETAILS_PATH);
    const read = gate();
    let attempts = 0;
    serve.responses.set(url.href, async () => {
      if (++attempts === 1) return reply(url, 503);
      await read.promise;
      if (attempts === 2 && shellRead === "fails") return reply(url, 503);
      return json(url, { ...serve.details.current[DETAILS_PATH], revision: 5 });
    });

    events.length = 0;
    await stage.change({
      ...storedSource(serve),
      baseUrl: SERVE_ORIGIN,
      detail: () => url,
    });
    assert.deepEqual(
      events.map(({ kind }) => kind),
      ["installed"],
    );
    assert.ok(stage.shell() === shell, "The shell stays mounted");
    assert.equal(attempts, 2);
    // The frame loads beside the detail that still loads.
    assert.deepEqual(stage.frameOrigins(), [SERVE_ORIGIN]);
    assert.doesNotMatch(
      stage.container.textContent,
      /The catalogue could not be loaded/,
    );

    await act(async () => {
      read.resolve();
      await flush();
    });
    assert.equal(
      stage.viewer.getByRole("main").textContent.includes("could not be shown"),
      shellRead === "fails",
    );
    if (shellRead === "fails") {
      const retry = stage.viewer.getByRole("button", { name: "Try again" });
      await act(async () => {
        fireEvent.click(retry);
        await flush();
      });
    }
    assert.equal(attempts, shellRead === "fails" ? 3 : 2);
    assert.ok(
      stage.shell() === shell,
      "The shell stays mounted after the retry",
    );
    assert.ok(stage.selectedTab().includes("Inspect"));
    assert.match(stage.viewer.getByRole("main").textContent, /Stored details/);
    assert.deepEqual(stage.frameOrigins(), [SERVE_ORIGIN]);
  });

for (const failure of ["version", "catalogue"] as const)
  test(`an installed live source with a ${failure} failure can return to saved frames with its edit`, async (t) => {
    const serve = editableEmbeddedServe(5);
    const stored = storedSource(serve);
    const live = liveSource(serve);
    const events: ViewerSourceChange[] = [];
    const onSourceChange = (event: ViewerSourceChange) => events.push(event);
    const start = () => undefined;
    const host = {
      liveStart: { state: "starting", start } as const,
      onSourceChange,
    };
    const stage = await mountSource(t, serve, stored, host);
    const shell = stage.shell();
    await stage.change(live);
    fireEvent.click(stage.viewer.getByRole("tab", { name: "Inspect" }));
    openPropsTab(stage.container);
    const active = () =>
      stage.viewer.getByRole<HTMLInputElement>("checkbox", { name: "Active" });
    await act(async () => {
      fireEvent.click(active());
      await flush();
    });
    assert.equal(renders(serve).length, 1);

    const detail = serve.detailUrl(COMPONENT_FAMILY);
    if (failure === "catalogue") {
      serve.index.deploymentId = "1".repeat(64);
      serve.responses.set(INDEX_URL, () => reply(new URL(INDEX_URL), 503));
    } else {
      serve.responses.set(detail.href, () =>
        json(detail, { schemaVersion: 99 }),
      );
    }
    await act(async () => {
      serve.streams[0]?.send(++serve.index.revision, serve.index.deploymentId);
      await flush();
    });
    assert.deepEqual(
      events.flatMap((event) =>
        event.kind === "failed" ? [[event.kind, event.error.code]] : [],
      ),
      [["failed", failure]],
    );
    assert.ok(stage.shell() === shell);

    await stage.change(stored, undefined, {
      liveStart: { state: "failed", start },
      onSourceChange,
    });
    assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
    assert.equal(active().checked, true);
    assert.equal(active().disabled, true);
    assert.ok(stage.shell() === shell);
  });
