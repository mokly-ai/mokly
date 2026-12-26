import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import { CanvasFrame } from "../src/canvas-frame/canvas-frame.js";

test("a late frame is marked by its earlier page, and its note lies over its veil, hidden from assistive technology", () => {
  const { container } = render(
    <>
      <CanvasFrame
        dimmed
        height={800}
        kind="desktop"
        label="Desktop · Light"
        late="kept"
        scheme="light"
        width={1280}
      >
        <span title="Earlier page" />
      </CanvasFrame>
      <CanvasFrame
        height={844}
        kind="mobile"
        label="Mobile · Light"
        late="empty"
        loading
        scheme="light"
        width={390}
      />
    </>,
  );
  const [kept, empty] = container.querySelectorAll("figure");
  assert.ok(kept && empty);
  assert.equal(kept.dataset.late, "kept");
  assert.equal(empty.dataset.late, "empty");
  for (const figure of [kept, empty]) {
    const clip = figure.querySelector(".mbk-canvas-frame-clip");
    assert.deepEqual(
      [...(clip?.children ?? [])].map((child) => child.className),
      [
        "mbk-canvas-frame-document mbk-reset",
        "mbk-canvas-frame-veil mbk-reset",
        "mbk-canvas-frame-note mbk-reset",
      ],
    );
    const note = clip?.lastElementChild;
    assert.equal(note?.getAttribute("aria-hidden"), "true");
    assert.equal(note?.textContent, "Loading…");
  }
});

test("a frame whose document is on its way shows no unavailable note", () => {
  const { container } = render(
    <>
      <CanvasFrame
        kind="mobile"
        label="Mobile · Light"
        loading
        scheme="light"
      />
      <CanvasFrame kind="mobile" label="Mobile · Dark" scheme="dark" />
    </>,
  );
  const [loading, unavailable] = container.querySelectorAll("figure");
  assert.equal(loading?.querySelector(".mbk-canvas-frame-note") === null, true);
  assert.equal(
    unavailable?.querySelector(".mbk-canvas-frame-note")?.textContent,
    "This preview is unavailable.",
  );
});
