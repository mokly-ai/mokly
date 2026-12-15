import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import {
  serveLiveSource,
  type ViewerError,
  type ViewerSelection,
} from "../src/index.js";
import { routeHref } from "../src/shell/routes.js";
import { defaultSelection } from "../src/shell/selection.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  DETAILS_PATH,
  fakeEmbeddedServe,
  HOME_PATH,
  SERVE_ORIGIN,
  type EmbeddedServe,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";
import { richDetails } from "./reader_unknown_fixtures.js";

const GUIDE = "guide";
const selection = { ...defaultSelection, screenPath: GUIDE };

function guideRevisions(serve: EmbeddedServe) {
  const { pages, tree, removedEntries } = serve.index;
  const record = removedEntries.find(({ entry }) => entry.kind === "page");
  assert.ok(record?.snapshotId);
  const { snapshotId } = record;
  const detail = serve.details.removed[snapshotId];
  assert.ok(detail);
  return {
    remove(next = snapshotId) {
      serve.index.pages = pages.filter(({ path }) => path !== GUIDE);
      serve.index.tree = tree.filter(
        (node) => node.kind !== "entry" || node.path !== GUIDE,
      );
      serve.index.removedEntries = removedEntries.map((item) =>
        item === record
          ? {
              ...item,
              snapshotId: next,
              entry: { ...item.entry, path: GUIDE, title: "Previous Guide" },
            }
          : item,
      );
      if (next !== snapshotId) delete serve.details.removed[snapshotId];
      serve.details.removed[next] = {
        ...detail,
        path: GUIDE,
        snapshotId: next,
        entries: detail.entries.map((entry) => ({ ...entry, path: GUIDE })),
      };
    },
    restore() {
      serve.index.pages = pages;
      serve.index.tree = tree;
      serve.index.removedEntries = removedEntries;
      serve.details.removed[snapshotId] = detail;
    },
  };
}

for (const mode of ["controlled", "uncontrolled"] as const) {
  test(`a live ${mode} viewer restores the current entry after showing a removed record at its path`, async (t) => {
    const serve = fakeEmbeddedServe();
    serve.goLive();
    const guide = guideRevisions(serve);
    const changes: ViewerSelection[] = [];
    const onSelectionChange = (next: ViewerSelection) => changes.push(next);
    const errors: ViewerError[] = [];
    const view = await renderEmbeddedServe(t, serve, {
      live: serveLiveSource({ origin: SERVE_ORIGIN }),
      ...(mode === "controlled"
        ? { selection, onSelectionChange }
        : { defaultSelection: selection, onSelectionChange }),
      onError: (error) => errors.push(error),
    });
    const heading = () =>
      within(view.container).getByRole("main").textContent ?? "";
    assert.match(heading(), /Guide/);
    guide.remove();
    await view.publish();
    assert.match(heading(), /Previous Guide/);
    guide.restore();
    await view.publish();
    assert.doesNotMatch(heading(), /Item not found|Previous Guide/);
    assert.match(heading(), /Guide/);
    assert.deepEqual(changes, []);
    assert.deepEqual(errors, []);
  });
}

test("accepting a Browse proposal clears a snapshot inferred from the same host path", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const guide = guideRevisions(serve);
  guide.remove();
  const changes: ViewerSelection[] = [];
  const view = await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    selection,
    onSelectionChange: (next) => changes.push(next),
  });
  guide.restore();
  await view.publish();
  const stage = () =>
    within(view.container).getByRole("main").textContent ?? "";
  assert.match(stage(), /Item not found/);
  const row = within(within(view.container).getByRole("navigation")).getByRole(
    "link",
    { name: /^Guide/ },
  );
  await act(async () => {
    fireEvent.click(row);
    await flush();
  });
  assert.deepEqual(changes, [selection]);
  assert.match(
    stage(),
    /Item not found/,
    "the host has not accepted the proposal",
  );
  await view.updateSelection({ ...selection });
  assert.doesNotMatch(stage(), /Item not found/);
  assert.match(stage(), /Guide/);
});

for (const replacement of ["current", "another snapshot"] as const) {
  test(`a restart keeps a path-only binding to its snapshot when the path has ${replacement}`, async (t) => {
    const serve = fakeEmbeddedServe();
    serve.goLive();
    const guide = guideRevisions(serve);
    guide.remove();
    const changes: ViewerSelection[] = [];
    const errors: ViewerError[] = [];
    const view = await renderEmbeddedServe(t, serve, {
      live: serveLiveSource({ origin: SERVE_ORIGIN }),
      selection,
      onSelectionChange: (next) => changes.push(next),
      onError: (error) => errors.push(error),
    });
    const stage = () =>
      within(view.container).getByRole("main").textContent ?? "";
    assert.match(stage(), /Previous Guide/);
    if (replacement === "current") guide.restore();
    else guide.remove("6".repeat(64));
    serve.index.deploymentId = "9".repeat(64);
    await view.publish();
    assert.match(stage(), /Item not found/);
    assert.deepEqual(changes, []);
    assert.deepEqual(errors, []);
  });
}

test("a live Used by link selects the instance in the reader's Desktop viewport", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const details = richDetails();
  for (const path of [COMPONENT_FAMILY, HOME_PATH]) {
    const file = details.find((detail) => detail.path === path);
    assert.ok(file && "revision" in file);
    serve.details.current[path] = file;
  }
  const view = await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    defaultSelection: { screenPath: COMPONENT_FAMILY, viewport: "desktop" },
  });
  const viewer = within(view.container);
  await act(async () => {
    fireEvent.click(viewer.getByRole("tab", { name: "Inspect" }));
    await flush();
  });
  const usedBy = view.container.querySelector<HTMLElement>(
    '[data-usage-section="used-by"]',
  );
  assert.ok(usedBy);
  await act(async () => {
    fireEvent.click(within(usedBy).getByRole("link", { name: "Home" }));
    await flush();
  });
  const selection = view.container.querySelector<HTMLElement>(
    '[data-inspect-section="selection"]',
  );
  assert.ok(selection);
  const selected = within(selection);
  assert.equal(
    selected.queryByText("Desktop · Light")?.textContent,
    "Desktop · Light",
  );
  assert.equal(
    selected.getByRole("link", { name: "Action" }).textContent,
    "Action",
  );
});

test("a replaced live deployment retains the fragment and instance named by its route", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    defaultSelection: { screenPath: DETAILS_PATH, viewport: "desktop" },
  });
  const viewer = within(view.container);
  const inspect = () => viewer.getByRole("tab", { name: "Inspect" });
  const row = within(viewer.getByRole("navigation")).getByRole("link", {
    name: /^Home/,
  });
  row.setAttribute(
    "href",
    routeHref(HOME_PATH, "section", {
      instance: "a".repeat(64),
      viewport: "desktop",
    }),
  );
  await act(async () => {
    fireEvent.click(row);
    await flush();
  });
  view.mounts.length = 0;
  serve.index.deploymentId = "9".repeat(64);
  await view.publish();
  assert.deepEqual(
    new Set(view.mounts.map(({ url }) => url.hash)),
    new Set(["#section"]),
  );
  assert.equal(inspect().getAttribute("aria-selected"), "true");
});
