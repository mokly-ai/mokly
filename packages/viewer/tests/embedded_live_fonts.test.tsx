import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { propertyOf } from "@mokly/frame/internal";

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

/** Hide the font set of each pane, as an image with the name `fonts` does. */
function nameImagesAfterFonts(t: TestContext): void {
  const prototype = HTMLIFrameElement.prototype;
  const { get } = Object.getOwnPropertyDescriptor(
    prototype,
    "contentDocument",
  )!;
  t.mock.getter(
    prototype,
    "contentDocument",
    function (this: HTMLIFrameElement) {
      const doc = get!.call(this) as Document | null;
      if (doc && !Object.hasOwn(doc, "fonts"))
        Object.defineProperty(doc, "fonts", {
          value: doc.createElement("img"),
        });
      return doc;
    },
  );
}

const sheet = '<link rel="stylesheet" href="/face.css"';
const sheetRules =
  '@font-face { font-family: Imported; src: url("/face.woff2"); }';
for (const { scenario, markup, css, read, applied } of [
  {
    scenario: "print-only import",
    markup: `${sheet}>`,
    css: '@import "/import.css" print;',
    read: true,
    applied: false,
  },
  {
    scenario: "narrow import",
    markup: `${sheet}>`,
    css: '@import url("/import.css") (max-width: 1px);',
    read: true,
    applied: false,
  },
  {
    scenario: "unsupported import",
    markup: `${sheet}>`,
    css: '@import "/import.css" supports(not (display: grid));',
    read: true,
    applied: false,
  },
  {
    scenario: "matching conditions",
    markup: `${sheet}>`,
    css: '@layer defaults; @import "/import.css" layer(defaults) supports(display: grid) screen;',
    read: true,
    applied: true,
  },
  {
    scenario: "import after a rule",
    markup: `${sheet}>`,
    css: 'p { color: red } @import "/import.css";',
    read: false,
    applied: false,
  },
  {
    scenario: "nested import",
    markup: `${sheet}>`,
    css: '@media screen { @import "/import.css"; }',
    read: false,
    applied: false,
  },
  {
    scenario: "disabled link",
    markup: `${sheet} disabled>`,
    css: sheetRules,
    read: false,
    applied: false,
  },
  {
    scenario: "sheet outside the preferred set",
    markup: `<style title="Preferred">p{color:red}</style>${sheet} title="Other">`,
    css: sheetRules,
    read: false,
    applied: false,
  },
  {
    scenario: "alternate sheet outside the preferred set",
    markup: '<link rel="alternate stylesheet" title="Other" href="/face.css">',
    css: sheetRules,
    read: false,
    applied: false,
  },
]) {
  test(`live panes use the applicable fonts with ${scenario}`, async (t) => {
    const serve = fakeEmbeddedServe();
    serve.goLive();
    const before = new URL(
      snapshotViewPath("before", HOME_PATH, "desktop", "light"),
      serve.generation,
    );
    const cssUrl = new URL("/face.css", SERVE_ORIGIN);
    const imported = new URL("/import.css", SERVE_ORIGIN);
    const font = new URL("/face.woff2", SERVE_ORIGIN);
    for (const [url, body, type] of [
      [
        before,
        `<!doctype html><head>${markup}</head><p>Before</p>`,
        "text/html",
      ],
      [cssUrl, css, "text/css"],
      [imported, sheetRules, "text/css"],
      [font, "face", "font/woff2"],
    ] as const)
      serve.responses.set(url.href, () => reply(url, 200, body, type));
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
    t.mock.method(
      Object.getPrototypeOf(CSS),
      "supports",
      (condition: string) => condition === "(display: grid)",
    );
    await act(async () => {
      fireEvent.click(
        within(view.container).getByRole("button", { name: "Side by side" }),
      );
      await flush();
    });
    const pane = [
      ...view.container.querySelectorAll<HTMLIFrameElement>(
        "iframe[data-mokly-comparison-frame]",
      ),
    ].find((frame) => frame.dataset.moklyPreviewSource === before.href);
    assert.ok(pane?.contentDocument);
    assert.deepEqual(
      [...pane.contentDocument.fonts.values()].map(({ family }) => family),
      applied ? ["Imported"] : [],
    );
    assert.equal(
      serve.reads.some(
        ({ kind, url }) => kind === "font" && url.href === font.href,
      ),
      read,
    );
  });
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
  nameImagesAfterFonts(t);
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
    const fonts = propertyOf(pane.contentDocument, "fonts");
    const [face, ...others] = fonts.values();
    assert.ok(face instanceof BinaryFontFace);
    assert.deepEqual(others, []);
    assert.equal(pane.getAttribute("aria-busy"), null);
    assert.equal(face.family, "Version Font");
    assert.equal(face.descriptors.weight, "700");
    assert.equal(new TextDecoder().decode(face.source), side);
  }
});
