import assert from "node:assert/strict";
import { test } from "node:test";

import { within } from "@testing-library/react";

import { serveLiveSource, type ViewerError } from "../src/index.js";
import { defaultSelection } from "../src/shell/selection.js";

import {
  fakeEmbeddedServe,
  HOME_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";

for (const scenario of ["new", "retained", "initial"] as const) {
  test(`a live viewer resolves a ${scenario} historical selection against its installed catalogue`, async (t) => {
    const serve = fakeEmbeddedServe();
    serve.goLive();
    const records = serve.index.removedEntries;
    const record = records.find(({ entry }) => entry.kind === "screen");
    assert.ok(record?.snapshotId);
    const selected = {
      ...defaultSelection,
      screenPath: record.entry.path,
      snapshotId: record.snapshotId,
    };
    const errors: ViewerError[] = [];
    if (scenario !== "retained") serve.index.removedEntries = [];
    const view = await renderEmbeddedServe(t, serve, {
      live: serveLiveSource({ origin: SERVE_ORIGIN }),
      onError: (error) => errors.push(error),
      ...(scenario === "retained"
        ? { defaultSelection: selected }
        : {
            onSelectionChange() {},
            selection:
              scenario === "new"
                ? { ...defaultSelection, screenPath: HOME_PATH }
                : selected,
          }),
    });
    const original = view.container.querySelector("[data-mokly-shell]");
    assert.ok(original, "the live shell stays mounted");
    if (scenario === "new") {
      await view.updateSelection(selected);
      assert.ok(
        view.container.querySelector("[data-mokly-shell]") === original,
      );
      assert.match(view.container.textContent, /Item not found/);
      assert.deepEqual(
        errors.map(({ code }) => code),
        ["selection"],
      );
    }
    if (scenario === "retained") {
      serve.index.removedEntries = [];
      await view.publish();
    }
    assert.match(view.container.textContent, /Item not found/);
    const filtered = {
      ...selected,
      search: "retired",
      viewport: "mobile",
    } as const;
    if (scenario === "retained")
      await view.select({ search: "retired", viewport: "mobile" });
    else await view.updateSelection(filtered);
    assert.equal(
      within(view.container).getByRole<HTMLInputElement>("searchbox").value,
      "retired",
    );
    serve.index.removedEntries = records;
    await view.publish();
    assert.ok(view.container.querySelector("[data-mokly-shell]") === original);
    assert.doesNotMatch(view.container.textContent, /Item not found/);
    assert.match(
      view.container.querySelector("main")?.textContent ?? "",
      /Retired/i,
    );
    assert.deepEqual(
      errors.map(({ code }) => code),
      scenario === "retained" ? [] : ["selection"],
    );
  });
}

test("a controlled live viewer accepts a snapshot added after the opening index", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const records = serve.index.removedEntries;
  const record = records.find(({ entry }) => entry.kind === "screen");
  assert.ok(record?.snapshotId);
  serve.index.removedEntries = [];
  const errors: ViewerError[] = [];
  const view = await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    onError: (error) => errors.push(error),
    onSelectionChange() {},
    selection: { ...defaultSelection, screenPath: HOME_PATH },
  });
  serve.index.removedEntries = records;
  await view.publish();
  await view.updateSelection({
    ...defaultSelection,
    screenPath: record.entry.path,
    snapshotId: record.snapshotId,
  });
  assert.match(
    view.container.querySelector("main")?.textContent ?? "",
    /Retired/i,
  );
  assert.deepEqual(errors, []);
});
