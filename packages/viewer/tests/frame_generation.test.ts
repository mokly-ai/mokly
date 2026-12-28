import assert from "node:assert/strict";
import { test } from "node:test";

import { detailKey } from "../src/catalogue/detail_fences.js";
import { holdDetail } from "../src/catalogue/held_details.js";
import { dataSnapshot } from "../src/shell/data_commit.js";
import { documentKeyOf } from "../src/shell/document_stage_frame.js";
import {
  nextFrameGeneration,
  type FrameGeneration,
} from "../src/shell/frame_source_hook.js";
import { frameSource, stageDocumentKey } from "../src/shell/stage_sources.js";

import {
  detailFixture,
  detailFileFixture,
  heldDetails,
  indexFixture,
} from "./catalogue_reader_fixture.js";

const KEY = "5".repeat(64);
const NEXT = "6".repeat(64);

const start = (source: string, documentKey?: string): FrameGeneration => ({
  source,
  documentKey,
  generation: 0,
});

test("a frame reloads only when its document key changes at the same source", () => {
  const frame = start("/a", KEY);
  assert.equal(nextFrameGeneration(frame, "/a", KEY), frame);
  assert.deepEqual(nextFrameGeneration(frame, "/a", NEXT), {
    source: "/a",
    documentKey: NEXT,
    generation: 1,
  });
});

test("a source change navigates the same frame element", () => {
  assert.deepEqual(nextFrameGeneration(start("/light", KEY), "/dark", NEXT), {
    source: "/dark",
    documentKey: NEXT,
    generation: 0,
  });
});

test("a switch to another screen's page gives a new element, and another source of the same page does not", () => {
  const home = { ...start("/home/light", KEY), page: "home" };
  assert.equal(
    nextFrameGeneration(home, "/details/light", NEXT, "details").generation,
    1,
  );
  assert.equal(
    nextFrameGeneration(home, "/home/dark", NEXT, "home").generation,
    0,
  );
  // A frame with no screen, such as a component's, navigates its element.
  assert.equal(nextFrameGeneration(start("/a", KEY), "/b", NEXT).generation, 0);
});

test("another source replaces an element that still loads its first page, also for the same page", () => {
  const home = { ...start("/home/light", KEY), page: "home" };
  const next = (
    current: FrameGeneration,
    source: string | undefined,
    documentKey: string | undefined,
    page?: string,
  ) => nextFrameGeneration(current, source, documentKey, page, true).generation;
  assert.equal(next(home, "/home/dark", NEXT, "home"), 1);
  assert.equal(next(start("/a", KEY), "/b", NEXT), 1);
  // The same source, and a source that is not known yet, keep the element.
  assert.equal(next(home, "/home/light", KEY, "home"), 0);
  assert.equal(next(home, undefined, undefined, "home"), 0);
});

test("a frame without a document key never reloads for it", () => {
  assert.equal(
    nextFrameGeneration(start("/preview"), "/preview", KEY).generation,
    0,
  );
  assert.equal(
    nextFrameGeneration(start("/preview", KEY), "/preview", undefined)
      .generation,
    0,
  );
});

test("a publication reloads exactly the frames whose document key changed", () => {
  const index = indexFixture();
  const details = heldDetails();
  const before = dataSnapshot(index, details);
  const request = { path: index.screens[1]!.path };
  const changed = detailFileFixture(request);
  changed.entries[0]!.views[0]!.documentKey = NEXT;
  changed.detailId = NEXT;
  const after = dataSnapshot(
    indexFixture((next) => {
      const screen = next.screens[1];
      assert.ok(screen && "detailId" in screen);
      screen.detailId = changed.detailId;
    }),
    new Map(details).set(detailKey(request), holdDetail(request, changed)),
  );
  const frames = (snapshot: typeof before) =>
    snapshot.catalogue.publicModel.screens.flatMap((screen) =>
      screen.views.map((view) => ({
        source: frameSource(screen, view)!,
        documentKey: stageDocumentKey(view, undefined),
      })),
    );
  const reloaded = frames(before).map((frame, at) => {
    const next = frames(after)[at]!;
    return (
      nextFrameGeneration(
        { ...frame, generation: 0 },
        next.source,
        next.documentKey,
      ).generation === 1
    );
  });
  assert.deepEqual(
    reloaded,
    frames(before).map((_, at) => at === 2),
  );
});

test("a page frame follows its key and a document frame its scheme's key", () => {
  const model = dataSnapshot(indexFixture(), heldDetails()).catalogue
    .publicModel;
  const page = model.pages[0]!;
  assert.equal(
    documentKeyOf(page, "dark"),
    detailFixture({ path: page.path }).documentKey,
  );
  const document = model.documents[0]!;
  const keys = detailFixture({ path: document.path }).documentKeys!;
  assert.equal(
    documentKeyOf(document, "light"),
    keys.find((key) => key.colorScheme === "light")?.documentKey,
  );
  assert.equal(
    documentKeyOf(document, "dark"),
    keys.find((key) => key.colorScheme === "dark")?.documentKey,
  );
});

test("saved component views supplied by controls reload when their detail key changes", () => {
  const index = dataSnapshot(indexFixture(), heldDetails()).catalogue
    .publicModel;
  const component = index.components[0]!;
  const saved = component.views[0]!;
  const preview = {
    viewport: saved.viewport,
    colorScheme: saved.colorScheme,
    variantPath: component.path,
    path: "components/button/index.mobile.html",
  };
  const first = start(preview.path, stageDocumentKey(saved, preview));
  const next = nextFrameGeneration(
    first,
    preview.path,
    stageDocumentKey(
      { ...saved, documentKey: { status: "ready", value: NEXT } },
      preview,
    ),
  );
  assert.equal(
    first.documentKey,
    detailFixture({ path: component.path }).views[0]!.documentKey,
  );
  assert.equal(next.generation, 1);
  const temporary = {
    ...preview,
    path: "/mokly-viewer/components/renders/current/index.html",
  };
  assert.equal(stageDocumentKey(saved, temporary), undefined);
});
