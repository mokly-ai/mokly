import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import { CanvasFrame } from "../src/canvas-frame/canvas-frame.js";

test("a dimmed frame is marked, and its veil lies between its document and its overlay", () => {
  const { container } = render(
    <>
      <CanvasFrame
        dimmed
        height={800}
        kind="desktop"
        label="Desktop · Light"
        marks={<span title="Selection" />}
        overlay={<span title="Divider" />}
        scheme="light"
        width={1280}
      >
        <span title="Welcome — desktop — light" />
      </CanvasFrame>
      <CanvasFrame
        height={800}
        kind="desktop"
        label="Desktop · Dark"
        scheme="dark"
        width={1280}
      >
        <span title="Welcome — desktop — dark" />
      </CanvasFrame>
    </>,
  );
  const [dimmed, clear] = container.querySelectorAll("figure");
  assert.ok(dimmed && clear);
  assert.equal(dimmed.getAttribute("data-dimmed"), "");
  assert.equal(clear.hasAttribute("data-dimmed"), false);
  // The veil follows the document and comes before the overlay, so the
  // overlay paints above it, and assistive technology skips it.
  const clip = dimmed.querySelector(".mbk-canvas-frame-clip");
  assert.deepEqual(
    [...(clip?.children ?? [])].map(
      (child) => child.getAttribute("title") ?? child.className,
    ),
    [
      "mbk-canvas-frame-document mbk-reset",
      "mbk-canvas-frame-veil mbk-reset",
      "Divider",
    ],
  );
  assert.equal(
    dimmed.querySelector(".mbk-canvas-frame-veil")?.getAttribute("aria-hidden"),
    "true",
  );
});
