/**
 * The cloud in the bar of the viewer drawings and the status that it opens.
 * The full bar draws the cloud before History only where the open branch has a
 * cloud machine, named and coloured by the machine's state, and only a start
 * draws the sheen. The status shows the facts of its state, in the popover
 * and at the start of More.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { cloudCopy } from "../fixtures/cloud-machine";
import type { CloudState } from "../fixtures/cloud-machine";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";

type Node = DefaultTreeAdapterMap["node"];

function page(id: string, viewport: Viewport = "desktop"): Node {
  return parse(readFileSync(screenFile(id, viewport, "light"), "utf8"));
}

const agent = "app/viewer/branch/agent";
const live = "app/viewer/branch/live";
const pullRequest = "app/viewer/pull-request";
const status = "app/viewer/menus/cloud-machine";

/** Each drawing with a cloud machine, by the state that its cloud shows. */
const drawn = [
  [agent, "running"],
  [agent + "/live-refused", "running"],
  [agent + "/loading", "starting"],
  [agent + "/paused", "paused"],
  [live, "running"],
  [live + "/starting", "starting"],
  [pullRequest + "/live", "running"],
  [pullRequest + "/live/starting", "starting"],
] as const satisfies readonly (readonly [string, CloudState])[];

test("the cloud says its machine's state, and only a start has the sheen", () => {
  for (const [id, state] of drawn) {
    const [cloud, ...more] = byClass(page(id), "fo-cloud");
    assert.ok(cloud, id);
    assert.equal(more.length, 0, id);
    const name = cloudCopy.title + ", " + cloudCopy.states[state];
    assert.equal(attribute(cloud, "title"), name, id);
    const [control, ...others] = elements(cloud, (element) =>
      /^firna-button-/.test(attribute(element, "data-testid") ?? ""),
    );
    assert.ok(control, id);
    assert.equal(others.length, 0, id);
    assert.equal(attribute(control, "aria-label"), name, id);
    assert.equal(label(control), "", id);
    const [glyph] = byClass(control, "fo-cloud-glyph");
    assert.ok(glyph, id);
    assert.equal(attribute(glyph, "data-cloud"), state, id);
    assert.equal(
      byClass(glyph, "fo-cloud-sheen").length,
      state === "starting" ? 1 : 0,
      id,
    );
  }
});

test("a branch without a cloud machine, and a phone's bar, draw no cloud", () => {
  for (const id of [
    "app/viewer/branch",
    pullRequest,
    agent + "/lost",
    live + "/failed",
    live + "/minutes",
  ])
    assert.equal(byClass(page(id), "fo-cloud").length, 0, id);
  for (const [id] of drawn)
    assert.equal(byClass(page(id, "mobile"), "fo-cloud").length, 0, id);
});

test("the popover and More show one status with the facts of its state", () => {
  const words = {
    running: cloudCopy.running.map((fact) => fact.label + fact.value),
    starting: cloudCopy.steps.map(
      ({ label: step, state }) => step + ", " + cloudCopy.stepStates[state],
    ),
    paused: [
      ...cloudCopy.paused.map((fact) => fact.label + fact.value),
      cloudCopy.wake,
    ],
  } as const;
  for (const [id, state] of [
    [status, "running"],
    [status + "/starting", "starting"],
    [status + "/paused", "paused"],
  ] as const)
    for (const viewport of ["desktop", "mobile"] as const) {
      const shown = byClass(page(id, viewport), "fo-cloud-status");
      // A desktop drawing draws the popover of the full bar and More.
      assert.equal(shown.length, viewport === "desktop" ? 2 : 1, id);
      for (const part of shown) {
        const text = label(part);
        assert.ok(text.includes(cloudCopy.states[state]), id);
        const facts = elements(
          part,
          ({ tagName }) => tagName === "li" || tagName === "p",
        ).map(label);
        const rows = byClass(part, "fo-cloud-fact").map((row) =>
          elements(row, ({ tagName }) => tagName === "dt" || tagName === "dd")
            .map(label)
            .join(""),
        );
        assert.deepEqual([...rows, ...facts], words[state], id);
      }
    }
});
