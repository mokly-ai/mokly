import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { loadIndexSource, sourceUrl } from "../src/catalogue/sources.js";
import { MoklyViewer } from "../src/viewer/component.js";

import {
  detailPairs,
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import {
  embeddedMarkup,
  heldEmbeddedMarkup,
} from "./presentation_v7_helpers.js";
import { showPropsSection } from "./props_section_on.js";
import { htmlIds, htmlReferences } from "./shell_markup.js";

const fixture = rawIndexFixture();

test("the embedded viewer renders the public fixture, default state and every host slot", () => {
  const html = embeddedMarkup({
    slots: {
      topBarStart: <button>Start</button>,
      topBarCenter: <button>Centre</button>,
      topBarEnd: <button>End</button>,
      railStart: <p>Above</p>,
      railEnd: <p>Below</p>,
      sidePanel: { content: <p>Discussion</p>, width: 320 },
      stageOverlay: { content: <span>Annotation</span>, pointerEvents: "none" },
      emptyState: <p>Choose your screen</p>,
    },
  });
  for (const text of [
    "Start",
    "Centre",
    "End",
    "Above",
    "Below",
    "Discussion",
    "Annotation",
    "Choose your screen",
  ])
    assert.ok(html.includes(text));
  assert.match(html, /width:320px/);
  assert.match(html, /pointer-events:none/);
  assert.doesNotMatch(html, /<script|Pick components/);
  // The bar starts with the mark and the host's start, centres the host's
  // centre, and ends with the host's end. The search stands in the catalogue.
  const order = [
    'aria-label="Mokly"',
    "<button>Start</button>",
    "<button>Centre</button>",
    "<button>End</button>",
    'aria-label="Catalogue"',
    "data-mokly-search",
  ].map((text) => [text, html.indexOf(text)] as const);
  for (const [text, position] of order) assert.ok(position >= 0, text);
  assert.deepEqual(
    order.map(([text]) => text),
    [...order].sort((a, b) => a[1] - b[1]).map(([text]) => text),
  );
});

test("the embedded viewer places the host's changesStart content in the Changes tab, after the change stepper and before Compared", () => {
  const html = embeddedMarkup({
    defaultSelection: { screenPath: "product/browse/home" },
    slots: { changesStart: <button>Re-run check</button> },
  });
  const order = [
    "Change 3 of 5",
    '<div data-mokly-slot="changesStart"><button>Re-run check</button></div>',
    'aria-label="Compared"',
  ].map((text) => [text, html.indexOf(text)] as const);
  for (const [text, position] of order) assert.ok(position >= 0, text);
  assert.deepEqual(
    order.map(([text]) => text),
    [...order].sort((a, b) => a[1] - b[1]).map(([text]) => text),
  );
});

for (const screenPath of [
  null,
  ...fixture.screens.map((entry) => entry.path),
  ...fixture.components.map((entry) => entry.path),
  "unknown-item",
])
  test(`the embedded viewer renders ${screenPath ?? "the catalogue home"} from catalogue data`, () => {
    const html = embeddedMarkup({ defaultSelection: { screenPath } });
    assert.match(html, /data-mokly-shell/);
    if (screenPath === "unknown-item") {
      assert.match(
        html,
        /<h2 class="mbk-reset">Item not found<\/h2><p class="mbk-reset">Nothing in the catalogue matches <code class="mbk-reset">unknown-item<\/code><\/p><a class="mbk-empty-link mbk-reset" href="\/">Go to the catalogue home<\/a>/,
      );
      assert.doesNotMatch(html, /mokly build|renamed or removed/);
    } else if (screenPath) {
      // The first render waits for the entry's detail; its frames follow it.
      assert.match(
        html,
        /aria-busy="true"[^>]*><p class="mbk-reset" role="status">Loading/,
      );
      assert.doesNotMatch(html, /<iframe/);
      assert.match(
        heldEmbeddedMarkup({ selection: { screenPath } }),
        /src="https:\/\/catalogue.example\/static\//,
      );
    }
  });

test("an object source requires a valid base and a URL source rejects an override", async () => {
  const { signal } = new AbortController();
  await assert.rejects(loadIndexSource(rawIndexFixture(), undefined, signal));
  await assert.rejects(
    loadIndexSource(
      "https://example.test/catalogue.json",
      "https://override.test",
      signal,
    ),
  );
  for (const value of [
    "file:///catalogue.json",
    "/relative.json",
    "https://user:pass@example.test/",
    "https://example.test/#secret",
  ])
    assert.throws(() => sourceUrl(value));
  assert.equal(
    (
      await loadIndexSource(
        rawIndexFixture(),
        "https://example.test/nested",
        signal,
      )
    ).root.href,
    "https://example.test/",
  );
});

test("the embedded viewer renders its default selection and host slots", () => {
  const selection = {
    screenPath: fixture.screens[0]!.path,
    viewport: "mobile",
    colorScheme: "dark",
    search: "TAG:forms phrase",
  } as const;
  const html = embeddedMarkup({
    defaultSelection: selection,
    slots: { topBarEnd: <b>Account</b> },
  });
  assert.match(html, /<b>Account<\/b>/);
  assert.match(html, /data-mokly-color-scheme="dark"/);
  assert.match(html, /value="phrase tag:forms"/);
  // The selection's viewport chooses the columns of the wide canvas, and the
  // Frames filter's viewport toggles show it.
  const held = heldEmbeddedMarkup({ selection });
  const cells = held.split(/(?=<div class="mbk-canvas-cell)/u).slice(1);
  const shown = cells.filter((cell) => !/^<div[^>]*\shidden=""/u.test(cell));
  const frames = (viewport: string) =>
    shown.filter((cell) => cell.includes(`data-workspace-frame="${viewport}"`));
  assert.ok(frames("mobile").length > 0);
  assert.equal(frames("desktop").length, 0);
  const toggle = (name: string) => {
    const input = new RegExp(
      `<input[^>]*data-frames-toggle="${name}"[^>]*>`,
      "u",
    ).exec(held)?.[0];
    assert.ok(input, name);
    return input;
  };
  assert.match(toggle("mobile"), /\schecked=""/u);
  assert.doesNotMatch(toggle("desktop"), /\schecked=""/u);
});

/** The prefix every id of one root carries: its main region's id less `mb-main`. */
function rootPrefix(ids: ReadonlySet<string>): string {
  const main = [...ids].find((id) => id.endsWith("mb-main"));
  assert.ok(main, "the root has a main region");
  return main.slice(0, -"mb-main".length);
}

test("independent embedded viewers keep IDs and references root-local", () => {
  const render = (identifierPrefix: string) =>
    embeddedMarkup({
      defaultSelection: { screenPath: fixture.components[0]!.path },
      identifierPrefix,
    });
  const first = render("primary");
  const second = render("secondary");
  const firstIds = htmlIds(first);
  const secondIds = htmlIds(second);

  assert.ok(firstIds.size > 0);
  const firstPrefix = rootPrefix(firstIds);
  const secondPrefix = rootPrefix(secondIds);
  assert.match(firstPrefix, /^mokly-.*primary/);
  assert.match(secondPrefix, /^mokly-.*secondary/);
  assert.ok([...firstIds].every((id) => id.startsWith(firstPrefix)));
  assert.ok([...secondIds].every((id) => id.startsWith(secondPrefix)));
  assert.deepEqual(
    [...firstIds].filter((id) => secondIds.has(id)),
    [],
  );
  assert.ok(htmlReferences(first).every((id) => firstIds.has(id)));
  assert.ok(htmlReferences(second).every((id) => secondIds.has(id)));
});

/** A component whose control names collide with the viewer's own ids. */
function collidingComponent() {
  const index = rawIndexFixture();
  const details = rawDetailFixtures();
  const component = index.components[0]!;
  if ("variantOf" in component) throw new Error("Missing component parent");
  const parent = details.current[component.path]!;
  parent.controls = { ...parent.controls, "mb-main": parent.controls!.label! };
  parent.propSchema = {
    ...parent.propSchema,
    properties: {
      ...parent.propSchema?.properties,
      "mb-main": parent.propSchema!.properties!.label!,
    },
  };
  parent.controlOrder = [...parent.controlOrder!, "mb-main"];
  for (const detail of parent.entries)
    detail.props = { ...detail.props, "mb-main": detail.props!.label! };
  // A routed saved variant's frame is selected from the first render.
  const variant = index.components.find(
    (entry) => "variantOf" in entry && entry.variantOf === component.path,
  )!;
  return {
    ...{ details, index, variant },
    markup: (identifierPrefix: string) =>
      embeddedMarkup({
        index,
        defaultSelection: { screenPath: variant.path },
        identifierPrefix,
      }),
  };
}

test("distinct identifier prefixes keep roots apart", () => {
  const { markup } = collidingComponent();
  const firstIds = htmlIds(markup("x"));
  const secondIds = htmlIds(markup("x-mb-prop-action"));
  assert.deepEqual(
    [...firstIds].filter((id) => secondIds.has(id)),
    [],
  );
});

test("published props have no fields", (t) => {
  showPropsSection(t);
  const { details, index, markup, variant } = collidingComponent();
  const propsOf = (html: string) => {
    const props = html.slice(html.indexOf('data-inspect-section="props"'));
    return props.slice(0, props.indexOf("</details>"));
  };
  assert.match(
    propsOf(markup("x")),
    /<p class="mbk-reset" role="status" tabindex="-1">Loading props…<\/p>/,
  );
  // Props show no fields until the routed detail arrives.
  const props = propsOf(
    heldEmbeddedMarkup({
      index,
      details: detailPairs(undefined, details),
      selection: { screenPath: variant.path },
    }),
  );
  assert.match(
    props,
    /<h3 class="mbk-reset" tabindex="-1">Saved props<\/h3><p class="mbk-reset">Default<\/p><\/div><\/div><p class="mbk-controls-notice mbk-reset">Open this catalogue locally to edit props\.<\/p>/,
  );
  assert.match(props, /<dt class="mbk-reset">mb-main<\/dt>/);
  assert.doesNotMatch(props, /<input|<select|mb-prop-/);
});

test("an index of another version shows the version headline without an action", () => {
  const index = { ...fixture, schemaVersion: 12 } as unknown as typeof fixture;
  const html = embeddedMarkup({ index });
  assert.match(
    html,
    /^<div class="mbk mokly-viewer mbk-empty mbk-reset" role="alert"[^>]*><h2 class="mbk-reset">This catalogue needs a compatible viewer<\/h2><\/div>$/,
  );
  assert.doesNotMatch(html, /<button|Try again|Reload/);
});

test("the embedded viewer is one busy status line while its index loads", () => {
  const html = renderToStaticMarkup(
    <MoklyViewer
      detail={(path) => `https://catalogue.example/entries/${path}.json`}
      index="https://catalogue.example/mokly-viewer/index.json"
    />,
  );
  assert.match(
    html,
    /^<div aria-busy="true" class="mbk mokly-viewer mbk-empty mbk-reset" tabindex="-1"[^>]*><p class="mbk-reset" role="status">Loading catalogue…<\/p><\/div>$/,
  );
});
