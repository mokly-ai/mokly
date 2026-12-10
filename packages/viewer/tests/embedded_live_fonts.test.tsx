import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { serveLiveSource } from "../src/index.js";
import { snapshotViewPath } from "../src/navigation/routes.js";

import { flush } from "./data_fakes.js";
import {
  fakeEmbeddedServe,
  HOME_PATH,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";
import { deferred } from "./frame_inspection_fixture.js";

class BinaryFontFace {
  constructor(
    readonly family: string,
    readonly source: BufferSource,
    readonly descriptors: FontFaceDescriptors,
  ) {}

  async load() {
    return this;
  }
}

test("each embedded live pane registers its version's transported fonts before it is ready", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const pending = deferred<Response>();
  const sides = ["before", "after"] as const;
  const fonts = sides.map(
    (side) => new URL(`fonts/${side}.woff2`, serve.generation),
  );
  for (const [at, side] of sides.entries()) {
    const pane = new URL(
      snapshotViewPath(side, HOME_PATH, "desktop", "light"),
      serve.generation,
    );
    const font = fonts[at]!;
    const sheet = new URL(`fonts/${side}.css`, serve.generation);
    serve.responses.set(pane.href, () =>
      reply(
        pane,
        200,
        `<!doctype html><link rel="stylesheet" href="${sheet.href}"><p>Version ${side}</p>`,
        "text/html",
      ),
    );
    serve.responses.set(sheet.href, () =>
      reply(
        sheet,
        200,
        `@font-face { font-family: "Version Font"; src: url(${side}.woff2) format("woff2"); font-weight: 700; } p { font-family: "Version Font"; }`,
        "text/css",
      ),
    );
    serve.responses.set(font.href, () =>
      side === "before"
        ? pending.promise
        : reply(font, 200, "after", "font/woff2"),
    );
  }
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    panelTab: "changes",
    onPanelTabChange() {},
    transport: serve.transport,
  });
  Object.defineProperty(globalThis, "FontFace", {
    configurable: true,
    value: BinaryFontFace,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "FontFace"));
  await act(async () => {
    fireEvent.click(
      within(view.container).getByRole("button", { name: "Side by side" }),
    );
    await flush();
  });
  const panes = () =>
    Array.from(
      view.container.querySelectorAll<HTMLIFrameElement>(
        "iframe[data-mokly-comparison-frame]",
      ),
    );
  assert.deepEqual(
    serve.reads
      .filter(({ kind }) => kind === "font")
      .map(({ url }) => url.href)
      .sort(),
    fonts.map(({ href }) => href).sort(),
  );
  assert.equal(panes().length, 0);
  await act(async () => {
    pending.resolve(reply(fonts[0]!, 200, "before", "font/woff2"));
    await flush();
  });
  assert.equal(panes().length, 2);
  for (const side of sides) {
    const pane = panes().find(({ srcdoc }) =>
      srcdoc.includes(`Version ${side}`),
    );
    assert.ok(pane?.contentDocument);
    const [face, ...others] = pane.contentDocument.fonts.values();
    assert.ok(face instanceof BinaryFontFace);
    assert.deepEqual(others, []);
    assert.equal(pane.getAttribute("aria-busy"), null);
    assert.equal(face.family, "Version Font");
    assert.equal(face.descriptors.weight, "700");
    assert.equal(new TextDecoder().decode(face.source), side);
  }
});
