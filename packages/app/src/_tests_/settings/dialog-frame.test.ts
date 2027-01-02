import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";

import { cleanup } from "@testing-library/react";

import { forget } from "../press-doubles";

import {
  backend,
  billing,
  failures,
  narrow,
  openRoute,
  resize,
  wide,
} from "./route-fixture";

/*
 * The settings styles that the drawings share, on the two frames that draw a
 * pane: the wide dialog and the full-screen layer.
 */

beforeEach(forget);

const sheet = (path: string) =>
  readFileSync(new URL("../../../" + path, import.meta.url), "utf8");

test("a state card takes the settings padding in the dialog and in the layer, and the dialog's frame keeps its own height", async (t) => {
  t.after(cleanup);
  // The document's order: the shared sheets, then the app's own.
  const styles = document.createElement("style");
  styles.textContent =
    ":root { --mk-space-6: 24px; --mk-space-10: 40px; }" +
    sheet("../../docs/mockups/styles/product/settings.css") +
    sheet("public/app.css");
  document.head.append(styles);
  t.after(() => styles.remove());
  const { failing } = backend(t);
  failing.add("workspaces");

  for (const width of [wide, narrow]) {
    resize(width);
    await openRoute(billing);
    assert.equal(failures().length, 1);
    const card = document.querySelector(".fo-state");
    assert.ok(card);
    assert.equal(getComputedStyle(card).paddingTop, "40px");
    // The dialog's surface bounds its frame, so the frame sets no height. The
    // layer fills the screen instead, and draws no dialog frame.
    const frame = document.querySelector(".fo-dialog-live");
    assert.equal(frame !== null, width === wide);
    if (frame) assert.equal(getComputedStyle(frame).minHeight, "0");
    cleanup();
  }
});
