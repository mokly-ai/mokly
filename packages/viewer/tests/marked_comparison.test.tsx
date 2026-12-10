import assert from "node:assert/strict";
import { test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { renderToStaticMarkup } from "react-dom/server";

import { heldEntryDetail } from "../src/catalogue/held_details.js";
import { createSnapshotPresentationLoader } from "../src/previews/presentation.js";
import { createComparisonDocuments } from "../src/shell/comparison_documents.js";
import {
  comparedFrames,
  comparedRowDocuments,
} from "../src/shell/comparison_selection.js";
import { SnapshotFrame } from "../src/shell/preview_frame.js";
import { publicComparedEntry } from "../src/shell/public_compared.js";

import { shellModelFixture } from "./catalogue_reader_fixture.js";
import { response } from "./comparison_lifecycle_harness.js";
import { unregisterDom } from "./dom_teardown.js";

const ORIGIN = "https://catalogue.test";
const GENERATION = `${ORIGIN}/mokly-viewer/diffs/generations/comparison/`;
const PATH = "components/action";
const BEFORE = `${GENERATION}snapshots/before/mokly-generated/components/action/index.mobile.html`;
const CURRENT = `${ORIGIN}/static/mokly-generated/components/action/index.mobile.html`;
const HTML =
  '<!doctype html><link rel="stylesheet" href="../style.css"><p>Action</p>';

test("a held same-document marker supplies a source only to a pinned before pane with both sides at the same path", () => {
  const model = shellModelFixture();
  const entry = model.components.find((entry) => entry.path === PATH)!;
  const compared = publicComparedEntry(
    entry,
    heldEntryDetail(model.details, entry),
  )!;
  const selection = [
    { entry, key: "mobile-light", scheme: "light", viewport: "mobile" },
  ] as const;
  const generations = new Map([[PATH, { url: GENERATION }]]);
  const frames = (row: typeof compared, pinnedBase?: string) =>
    comparedFrames(
      selection,
      generations,
      () => ({ compared: row, usingChanged: new Set() }),
      pinnedBase,
    );

  const pinned = frames(compared, `${ORIGIN}/data/index.json`);
  assert.deepEqual(pinned[0]?.documents, {
    before: { address: BEFORE, source: CURRENT },
    after: { address: CURRENT },
  });
  assert.deepEqual(comparedRowDocuments(pinned), [
    {
      entry: PATH,
      documents: [{ address: BEFORE, source: CURRENT }, { address: CURRENT }],
    },
  ]);
  assert.deepEqual(frames(compared)[0]?.documents, {
    before: { address: BEFORE },
    after: {
      address: `${GENERATION}snapshots/after/mokly-generated/components/action/index.mobile.html`,
    },
  });
  const withoutBase = publicComparedEntry(entry, undefined)!;
  assert.deepEqual(frames(withoutBase, ORIGIN)[0]?.documents, {
    before: { address: BEFORE },
    after: { address: CURRENT },
  });
  assert.deepEqual(
    frames({ ...compared, basePath: "components/previous-action" }, ORIGIN)[0]
      ?.documents,
    {
      before: {
        address: `${GENERATION}snapshots/before/mokly-generated/components/previous-action/index.mobile.html`,
      },
      after: { address: CURRENT },
    },
  );
  const [mobile] = compared.views;
  assert.deepEqual(
    frames({ ...compared, views: [{ ...mobile!, state: "added" }] }, ORIGIN)[0]
      ?.documents,
    { after: { address: CURRENT } },
  );
  assert.deepEqual(
    frames(
      { ...compared, views: [{ ...mobile!, state: "removed" }] },
      ORIGIN,
    )[0]?.documents,
    { before: { address: BEFORE } },
  );
});

function pinnedLoader(fetch: (input: RequestInfo | URL) => Promise<Response>) {
  return createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "pinned", comparisonUrl: GENERATION },
    {
      baseUrl: ORIGIN,
      fetch,
      parse: (html) => new DOMParser().parseFromString(html, "text/html"),
    },
  );
}

test("pinned panes share a fetch but resolve resources against their own pane addresses", async (t) => {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  const fetches: string[] = [];
  const loader = pinnedLoader(async (input) => {
    const address = String(input);
    fetches.push(address);
    return response(address.slice(0, -".html".length), 200, HTML);
  });
  const signal = new AbortController().signal;
  const documents = createComparisonDocuments(() => loader);
  const loaded = { url: GENERATION };
  const panes = [{ address: BEFORE, source: CURRENT }, { address: CURRENT }];
  await documents.present(loaded, panes, signal);
  assert.deepEqual(fetches, [CURRENT]);
  const state = documents.state(loaded, panes);
  assert.equal(state.status, "ready");
  const before = state.presentations.get(BEFORE)!;
  const current = state.presentations.get(CURRENT)!;
  assert.deepEqual(
    [before, current].map(({ snapshotAddress, sourceAddress }) => [
      snapshotAddress,
      sourceAddress,
    ]),
    [
      [BEFORE, CURRENT],
      [CURRENT, CURRENT],
    ],
  );
  assert.deepEqual(
    [before, current].map(({ srcdoc }) => /href="([^"]+)"/u.exec(srcdoc)?.[1]),
    [
      `${GENERATION}snapshots/before/mokly-generated/components/style.css`,
      `${ORIGIN}/static/mokly-generated/components/style.css`,
    ],
  );
  assert.ok(
    renderToStaticMarkup(
      <SnapshotFrame presentation={before} title="Before" />,
    ).includes(`data-mokly-preview-source="${CURRENT}"`),
  );
  assert.equal(await loader.load(BEFORE, signal, CURRENT), before);
  assert.equal(await loader.load(CURRENT, signal), current);
  assert.deepEqual(fetches, [CURRENT]);
});

test("a pinned before pane confines its source and validates the response against that source", async (t) => {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  const fetches: string[] = [];
  const loader = pinnedLoader(async (input) => {
    fetches.push(String(input));
    return response(BEFORE, 200, HTML);
  });
  const signal = new AbortController().signal;
  const unavailable = { message: "The comparison is unavailable." };
  for (const [address, source] of [
    [
      BEFORE,
      `${ORIGIN}/data/static/mokly-generated/components/action/index.mobile.html`,
    ],
    [
      BEFORE,
      "https://other.test/static/mokly-generated/components/action/index.mobile.html",
    ],
    [BEFORE, BEFORE],
    [CURRENT, CURRENT],
  ] as const) {
    await assert.rejects(loader.load(address, signal, source), unavailable);
  }
  assert.deepEqual(fetches, []);
  await assert.rejects(loader.load(BEFORE, signal, CURRENT), unavailable);
  assert.deepEqual(fetches, [CURRENT]);
});
