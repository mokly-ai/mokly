import assert from "node:assert/strict";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { LoadedPreview } from "../packages/viewer/dist/previews/request.js";
import { CanvasRemovedStage } from "../packages/viewer/dist/shell/canvas_removed.js";

import { inShellStore } from "./helpers/viewer_catalogue.js";

const SNAPSHOT =
  "https://catalogue.test/mokly-viewer/diffs/generations/preview/snapshots/before/archive/removed.html";

test("an incomplete ready state renders the retryable unavailable state", () => {
  const loaded: LoadedPreview = {
    content: { kind: "page", url: SNAPSHOT },
    generation:
      "https://catalogue.test/mokly-viewer/diffs/generations/preview/",
    url: "https://catalogue.test/mokly-viewer/diffs/generations/preview/entries/removed.json",
  };
  let html = "";
  assert.doesNotThrow(() => {
    html = renderToStaticMarkup(
      inShellStore(
        createElement(CanvasRemovedStage, {
          colorScheme: "light",
          data: {
            path: "removed-page",
            kind: "page",
            title: "Removed page",
          },
          retry: () => undefined,
          state: { status: "ready", loaded, presentations: new Map() },
          viewport: "both",
        }),
      ),
    );
  });
  assert.match(
    html,
    /<h2 class="mbk-reset">Previous version unavailable<\/h2>/,
  );
  assert.match(html, /The previous version could not be loaded\./);
  assert.match(html, /data-mokly-preview-retry=""[^>]*>Try again<\/button>/);
  assert.doesNotMatch(html, /<iframe/);
});
