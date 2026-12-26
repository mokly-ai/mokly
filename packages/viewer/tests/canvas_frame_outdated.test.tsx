import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { registerDom, renderInShell } from "./canvas_frame_fixture.js";
import { liveFrames } from "./canvas_frame_kinds_fixture.js";
import { flush } from "./data_fakes.js";

/**
 * Adapters whose every mount finds a page that an earlier Mokly built: a
 * built-in frame error, and a custom adapter's own error with the same code.
 */
const OUTDATED_ADAPTERS: readonly FrameAdapter[] = [
  { mount: () => Promise.reject(new FrameError("version")) },
  {
    mount: () =>
      Promise.reject(Object.assign(new Error("old page"), { code: "version" })),
  },
];

test("each live frame whose page an earlier Mokly built names the way on, without Try again", async (t) => {
  registerDom(t);
  for (const [index, adapter] of OUTDATED_ADAPTERS.entries()) {
    for (const { kind: frameKind, path, node } of liveFrames()) {
      const kind = `${frameKind}, adapter ${index}`;
      const frame = renderInShell(adapter, path, node);
      try {
        await act(flush);
        const status = frame.container.querySelector('[role="status"]');
        assert.equal(
          status?.textContent,
          "This preview was built with an older version of Mokly. Update Mokly in the project, then publish it again.",
          kind,
        );
        assertSameElement(status?.querySelector("button, a"), null, kind);
      } finally {
        frame.unmount();
      }
    }
  }
});
