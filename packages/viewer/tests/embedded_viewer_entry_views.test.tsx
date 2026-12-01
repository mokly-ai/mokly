import assert from "node:assert/strict";
import { test } from "node:test";

import { Window } from "happy-dom";

import type { CatalogueReadModel, EntryDetailV5 } from "@mokly/model";

import type { DetailRequest } from "../src/catalogue/detail_fences.js";
import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { routeDetailRequests } from "../src/shell/data_requests.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { embeddedDataSource } from "../src/viewer/index_source.js";

import {
  detailPairs,
  detailFixture,
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import {
  embeddedMarkup,
  heldEmbeddedMarkup,
  offeredModeTiles,
  withDarkViews,
} from "./presentation_v7_helpers.js";

const SECOND = "components/action/second";

/** The fixture with a second saved variant of Action beside Default. */
function withSecondVariant(): CatalogueReadModel {
  const index = rawIndexFixture();
  const original = index.components.find(
    (entry) => entry.path === "components/action/default",
  )!;
  index.components = [
    ...index.components,
    {
      ...structuredClone(original),
      path: SECOND,
      title: "Second",
      views: original.views.map((view) => structuredClone(view)),
    },
  ];
  const componentFolder = index.tree.find(
    (node) => node.kind === "folder" && node.path === "components",
  );
  const actionNode = componentFolder?.children?.find(
    (node) => node.kind === "entry" && node.path === "components/action",
  );
  if (actionNode?.kind === "entry")
    actionNode.children = [
      ...(actionNode.children ?? []),
      { kind: "entry", path: SECOND },
    ];
  return index;
}

test("the embedded viewer selects a component variant entry in navigation, chrome, and preview", () => {
  const index = withSecondVariant();
  const html = embeddedMarkup({
    index,
    defaultSelection: { screenPath: SECOND },
  });
  assert.match(html, /<h2 class="mbk-reset">Action<\/h2>/);
  const path =
    /<div class="mbk-meta-row mbk-reset" data-inspect-path=""[^]*?<\/code>/u.exec(
      html,
    )?.[0];
  assert.equal(path?.replace(/<[^>]+>/gu, ""), `Path${SECOND}`);
  assert.match(
    html,
    /Variant of<\/span>[^]*?href="\/view\/components\/action\/"[^]*?Action<\/a>/u,
  );
  assert.match(
    html,
    /<button aria-pressed="true" class="mbk-inspect-variant mbk-reset" data-checked="" data-inspect-variant="components\/action\/second" type="button">[^]*?Second<\/button>/u,
  );
  assert.equal(
    html.match(/aria-pressed="true" class="mbk-inspect-variant/gu)?.length,
    1,
  );
  assert.match(
    html,
    /data-nav-disclosure="variants:components\/action"[^]*data-route="components\/action\/second\/index\.html"/,
  );
  // The preview renders once the variant's detail is held.
  const fixtures = rawDetailFixtures();
  fixtures.current[SECOND] = {
    ...structuredClone(fixtures.current["components/action/default"]!),
    entry: { kind: "component", path: SECOND },
  };
  assert.match(
    heldEmbeddedMarkup({
      index,
      details: detailPairs(undefined, fixtures),
      selection: { screenPath: SECOND },
    }),
    /components\/action\/second\/index\.(?:mobile|desktop)\.html/,
  );
});

test("the embedded viewer requests a variant parent and shows its usage", async () => {
  const rawIndex = rawIndexFixture();
  const index = readCatalogueIndex(rawIndex);
  const calls: string[] = [];
  const source = embeddedDataSource(
    rawIndex,
    { index, root: new URL("https://catalogue.example/") },
    (path, snapshotId) => {
      calls.push(path);
      return detailFixture({ path, ...(snapshotId ? { snapshotId } : {}) });
    },
    { deploymentChanged() {}, detailFailed() {} },
  );
  const route = routeFromUrl(
    // The route resolver needs the same validated index that the source holds.
    // Its details are not needed to resolve a current selection.
    createCatalogue(shellCatalogueModel(index, new Map())),
    new URL("/view/components/action/default/", "https://catalogue.example"),
  );
  const requests = routeDetailRequests(index, route);
  const details: (readonly [DetailRequest, EntryDetailV5])[] = [];
  for (const request of requests)
    details.push([
      request,
      await source.loadDetail(request, index, new AbortController().signal),
    ]);
  assert.deepEqual(calls, ["components/action/default", "components/action"]);
  const parentDetail = details.find(
    ([request]) => request.path === "components/action",
  )?.[1];
  assert.ok(parentDetail?.workspace);
  parentDetail.workspace = {
    ...parentDetail.workspace,
    affected: [],
    usedBy: [
      {
        entryPath: "product/browse/home",
        entryKind: "screen",
        title: "Welcome",
        viewport: "mobile",
        colorScheme: "light",
        instanceKey: "a".repeat(64),
        direct: true,
        removed: false,
        comparisonEligible: false,
        instances: 3,
        views: 4,
      },
      {
        entryPath: "product/browse/details",
        entryKind: "screen",
        title: "Details",
        viewport: "desktop",
        colorScheme: "light",
        instanceKey: "b".repeat(64),
        direct: false,
        removed: false,
        comparisonEligible: false,
        instances: 2,
        views: 2,
      },
    ],
  };
  const html = heldEmbeddedMarkup({
    index: rawIndex,
    details,
    selection: { screenPath: "components/action/default" },
  });
  assert.match(html, /<h3 class="mbk-reset" tabindex="-1">Used by<\/h3>/);
  assert.match(html, /data-usage-section="used-by"[\s\S]*>Welcome<\/a>/);
  const { document } = new Window();
  document.body.innerHTML = html;
  const heading = document.querySelector(
    '[data-inspect-section="usage"] > summary',
  );
  assert.equal(heading?.textContent, "Usage 2");
});

test("the embedded viewer resolves light fallback evidence across status, marks and comparison", () => {
  const index = rawIndexFixture();
  const screen = index.screens.find(
    (entry) => entry.path === "product/browse/home",
  );
  if (!screen) throw new Error("Missing mixed-view fixture");
  screen.changes = { status: "ready", kind: "changed", included: true };
  screen.views = screen.views.map((view) => ({
    ...view,
    comparison: {
      status: "ready",
      kind: view.viewport === "mobile" ? "unmodified" : "changed",
      eligible: view.viewport !== "mobile",
    },
  }));
  // Action and its variants offer Dark, so the catalogue has dark previews.
  for (const component of index.components) {
    component.colorSchemes = ["light", "dark"];
    component.views = withDarkViews(component.views);
  }

  const html = embeddedMarkup({
    index,
    defaultSelection: {
      screenPath: screen.path,
      viewport: "both",
      colorScheme: "dark",
    },
  });

  // The selection shows both viewports, each in the light scheme of the
  // light-only screen, so the changed desktop view decides the status and
  // offers the comparison, and no toggle hides a changed view.
  assert.match(html, /data-workspace-status="">Changed</);
  assert.deepEqual(offeredModeTiles(html), [
    "current",
    "side",
    "overlay",
    "difference",
    "swipe",
  ]);
  assert.match(html, /data-frames-toggle="dark" disabled=""/);
  assert.doesNotMatch(html, /data-view-changed="(?:scheme|viewport)">/);
});

test("an embedded root with dark previews draws the preview scheme control of a use case and a document in Inspect, not in the top bar", () => {
  const index = rawIndexFixture();
  // Action and its variants offer Dark, so the catalogue has dark previews.
  for (const component of index.components) {
    component.colorSchemes = ["light", "dark"];
    component.views = withDarkViews(component.views);
  }
  // A use case and a document each show one preview scheme: the use case's
  // Frames filter chooses it, and the document's Dark preview button.
  for (const [screenPath, control, count] of [
    ["tour", /data-frames-toggle="(?:light|dark)"[^>]*type="radio"/gu, 2],
    ["product", /aria-label="Dark preview"[^>]*data-workspace-scheme=""/gu, 1],
  ] as const) {
    const html = heldEmbeddedMarkup({ index, selection: { screenPath } });
    const bar =
      /<header[^>]*class="mbk-topbar[^"]*"[^>]*>([^]*?)<\/header>/u.exec(
        html,
      )?.[1];
    assert.ok(bar, `${screenPath}: the top bar renders`);
    assert.doesNotMatch(
      bar,
      /data-workspace-scheme|data-frames-toggle/u,
      screenPath,
    );
    const inspect = html.slice(html.indexOf('class="mbk-inspect mbk-reset"'));
    assert.equal(html.match(control)?.length, count, screenPath);
    assert.equal(
      inspect.match(control)?.length,
      count,
      `${screenPath}: Inspect`,
    );
  }
});

test("the embedded viewer preserves comparison ineligibility while view evidence is unknown", () => {
  const index = rawIndexFixture();
  const component = index.components.find(
    (entry) => entry.path === "components/action",
  );
  if (!component || component.variantOf !== undefined)
    throw new Error("Missing component fixture");
  component.changes = { status: "ready", kind: "changed", included: true };

  const html = embeddedMarkup({
    index,
    defaultSelection: { screenPath: component.path },
  });

  assert.match(html, /data-workspace-status="">Changed</);
  assert.match(html, /aria-label="Compared"/);
  assert.deepEqual(offeredModeTiles(html), []);
});
