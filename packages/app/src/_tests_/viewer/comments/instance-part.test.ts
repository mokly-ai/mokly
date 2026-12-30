import "../../dom";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";

import type { EntryDetailV6 } from "@mokly/viewer";

import type { CommentThreadAnchor } from "../../../data/comments";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const family = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../docs/protocol/fixtures/detail-records/family.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as EntryDetailV6;

const innerKey =
  "ce104703a9377d67fc4d0f77b09cd80d2b54b51c433441eed266133081c1b94e";

function picked(key: string): CommentThreadAnchor {
  return {
    commit: "a".repeat(40),
    screenPath: "order",
    viewport: "desktop",
    colorScheme: "light",
    part: {
      kind: "element",
      owner: { kind: "instance", key, copy: 0 },
      path: [0, 1],
      tag: "div",
      id: null,
      className: null,
      text: 0,
    },
  };
}

/*
 * The key that the viewer gives a picked element's holder is the key of the
 * decoded detail, which the detail file itself does not carry. The instance
 * part takes the record that holds that key, with its component's title.
 */
test("a picked element's holder is named from the decoded detail", async () => {
  const { instancePart } = await import("../../../viewer/comments/pick");
  const { decodeEntryDetail } = await import("@mokly/viewer");
  const detail = decodeEntryDetail(family).find(
    ({ entry }) => entry.path === "order",
  );
  assert.ok(detail);
  const read = async () => detail;
  const titles = new Map([["box", "Box"]]);
  const found = await instancePart(picked(innerKey), read, titles);
  assert.deepEqual(found?.part, {
    kind: "instance",
    key: innerKey,
    title: "Box",
    instanceId: "inner",
  });
  const unknown = await instancePart(picked("f".repeat(64)), read, titles);
  assert.equal(unknown, undefined);
});
