import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/viewer";

import { entryHolds, listedPath } from "../../../data/comment-thread-entry";
import type { CommentThreadAnchor } from "../../../data/comments";
import {
  commentEntries,
  screenAnchor,
  shownView,
  threadHome,
} from "../../../viewer/comments/entries";

/*
 * Which threads belong to each kind of catalogue entry. The fixture has the
 * use case "tour" with the steps home and details, and the component action
 * with the variant default.
 */
const index = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../docs/protocol/fixtures/catalogue.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as CatalogueReadModel;
const entries = commentEntries(index);
const home = "product/browse/home";
const details = "product/browse/details";

function anchor(screenPath: string, stepIndex?: number): CommentThreadAnchor {
  return {
    commit: "a".repeat(40),
    screenPath,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    viewport: "desktop",
    colorScheme: "light",
    part: { kind: "screen" },
  };
}

const holds = (path: string, on: CommentThreadAnchor) => {
  const entry = entries.get(path);
  assert.ok(entry);
  return entryHolds(entry.threads, on);
};

test("a thread on a step belongs to its use case, not to the screen", () => {
  assert.equal(holds("tour", anchor(details, 1)), true);
  assert.equal(holds(details, anchor(details, 1)), false);
  assert.equal(holds("tour", anchor(details)), false);
  assert.equal(holds(details, anchor(details)), true);
});

test("a thread on a step that no use case has stays on its screen", () => {
  assert.equal(holds("tour", anchor(details, 7)), false);
  assert.equal(holds(details, anchor(details, 7)), true);
});

test("a component's set holds the threads of each of its rows", () => {
  const row = "components/action/default";
  assert.equal(holds("components/action", anchor(row)), true);
  assert.equal(holds(row, anchor("components/action")), true);
});

test("the list read filters by the path only where one path holds every thread", () => {
  const listed = (path: string) => {
    const entry = entries.get(path);
    return entry && listedPath(entry.threads);
  };
  assert.equal(listed(home), home);
  assert.equal(listed("guide"), "guide");
  assert.equal(listed("tour"), undefined);
  assert.equal(listed("components/action"), undefined);
});

test("a thread opens on the shown entry that holds it, else on its own", () => {
  assert.equal(threadHome(entries, anchor(home), undefined), home);
  assert.equal(threadHome(entries, anchor(details, 1), "tour"), "tour");
  assert.equal(threadHome(entries, anchor(details, 1), home), "tour");
  assert.equal(threadHome(entries, anchor("gone"), home), "gone");
  const row = anchor("components/action/default");
  assert.equal(
    threadHome(entries, row, "components/action"),
    "components/action",
  );
});

test("a comment on the screen names a view that the screen has", () => {
  const wanted = { viewport: "desktop", colorScheme: "dark" } as const;
  const views = [
    { viewport: "mobile", colorScheme: "light" },
    { viewport: "desktop", colorScheme: "light" },
  ] as const;
  assert.deepEqual(
    screenAnchor("a".repeat(40), home, wanted, views),
    anchor(home),
  );
  assert.equal(
    screenAnchor("a".repeat(40), "guide", wanted, []).colorScheme,
    "dark",
  );
});

test("a comment on the screen names the one view that the stage shows", () => {
  const both = { viewport: "both", scheme: "dark" } as const;
  const stage = { viewport: "mobile", colorScheme: "light" } as const;
  const screen = entries.get(home);
  const desktop = { viewport: "desktop", colorScheme: "dark" };
  assert.deepEqual(shownView(both, stage, screen, true), stage);
  assert.deepEqual(shownView(both, undefined, screen, true), {
    ...desktop,
    viewport: "mobile",
  });
  assert.deepEqual(shownView(both, stage, screen, false), desktop);
  assert.deepEqual(shownView(both, stage, entries.get("tour"), false), stage);
});
