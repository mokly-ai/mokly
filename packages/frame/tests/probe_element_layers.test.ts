import assert from "node:assert/strict";
import test from "node:test";

import { documentDouble } from "../../../tests/helpers/document_members.js";
import { pageDocument } from "../src/dom_methods.js";
import { elementInspection } from "../src/probe/elements.js";
import { unavailableMetadata } from "../src/probe/metadata.js";

import { digests, end, layerFixture, start } from "./probe_layer_fixture.js";
import { inner, runtimeFixture } from "./probe_runtime_fixture.js";

const SVG = "http://www.w3.org/2000/svg";
const MATHML = "http://www.w3.org/1998/Math/MathML";

test("the layer list holds each element under body in tree order with its fields", (t) => {
  const fixture = layerFixture(
    t,
    [[inner, null]],
    `${start(0, inner)}<section id="card" class="card wide">
      foo<b>a</b>bar \t<i id="" class=""></i></section>${end(0)}<p>\u00a0a</p>
      <template><u>content</u></template><noscript>text<span>inside</span></noscript>`,
  );
  const { doc } = fixture;
  doc.head.append(doc.createElement("meta"));
  doc
    .querySelector("section")!
    .append(
      doc.createElementNS(SVG, "circle"),
      doc.createElementNS(MATHML, "mi"),
    );
  const host = doc.createElement("div");
  host.attachShadow({ mode: "open" }).innerHTML = "<em>shadow</em>";
  doc.body.append(doc.createElementNS("urn:other", "x-custom"), host);

  const { layers, places } = fixture.list();
  const ids = layers.map(([element]) => element);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => Number.isSafeInteger(id) && id > 0));
  const [section, b, i, circle, mi, p, noscript, custom, div] = ids;
  assert.deepEqual(
    { layers, places },
    {
      layers: [
        [
          section,
          "section",
          0,
          null,
          "r-0",
          "card",
          "card wide",
          digests.foobar,
        ],
        [b, "b", 0, section, "r-0", null, null, digests.a],
        [i, "i", 0, section, "r-0", "", "", digests.empty],
        [circle, "circle", 1, section, "r-0", null, null, digests.empty],
        [mi, "mi", 2, section, "r-0", null, null, digests.empty],
        [p, "p", 0, null, null, null, null, digests.nbspA],
        [noscript, "noscript", 0, null, null, null, null, digests.empty],
        [custom, "x-custom", 3, null, null, null, null, digests.empty],
        [div, "div", 0, null, null, null, null, digests.empty],
      ],
      places: [],
    },
  );
});

test("each region without a layer has the place of its nearest layer and position", (t) => {
  const fixture = layerFixture(
    t,
    [
      [null, null],
      [inner, 0],
      [null, 0],
      [inner, 0],
      [inner, 0],
      [null, 4],
    ],
    `<div id="a"></div>${start(1, inner)}${end(1)}
    <div id="b"><span></span>${start(2)}text only${end(2, true)}</div>
    <noscript id="n">${start(3, inner)}<em></em>${end(3)}</noscript>
    <section>${start(4, inner)}${start(5)}<i id="i"></i>${end(5, true)}${end(4)}</section>`,
  );
  const ids = fixture.ids();
  const { layers, places } = fixture.list();
  assert.deepEqual(
    {
      regions: layers.map(([, tag, , , region]) => [tag, region]),
      places,
    },
    {
      regions: [
        ["div", "r-0"],
        ["div", "r-0"],
        ["span", "r-0"],
        ["noscript", "r-0"],
        ["section", "r-0"],
        ["i", "r-5"],
      ],
      places: [
        ["r-1", null, 1],
        ["r-2", ids.b, 1],
        ["r-3", ids.n, 0],
      ],
    },
  );
  const empty = layerFixture(t, [[null, null]], "text only");
  assert.deepEqual(empty.list(), { layers: [], places: [["r-0", null, 0]] });
});

test("a session id stays with its node and the frame never gives an id twice", (t) => {
  const fixture = layerFixture(
    t,
    [],
    '<p id="a"></p><p id="b"></p><p id="c"></p>',
  );
  const { doc } = fixture;
  const first = fixture.ids();
  const [a, b, c] = ["#a", "#b", "#c"].map((id) => doc.querySelector(id)!);
  doc.body.prepend(c!);
  const moved = fixture.ids();
  const next = doc.createElement("p");
  next.id = "b";
  b!.replaceWith(next);
  const replaced = fixture.ids();
  a!.remove();
  doc.body.append(a!);
  assert.deepEqual(
    {
      moved,
      order: fixture.list().layers.map(([element]) => element),
      fresh: Object.values(first).includes(replaced.b!),
    },
    {
      moved: first,
      order: [first.c, replaced.b, first.a],
      fresh: false,
    },
  );
});

test("a layer list cuts each tag, id, and class to its first 1,024 code points", (t) => {
  const fixture = layerFixture(t, [], "");
  const { doc } = fixture;
  const long = "\u{1F600}".repeat(1025);
  const element = doc.createElement(`x-${"a".repeat(1100)}`);
  element.id = long;
  element.className = `${"b".repeat(1024)}c`;
  doc.body.append(element);
  const [[, tag, , , , id, className]] = fixture.list().layers as [
    [number, string, number, null, null, string, string, number],
  ];
  assert.deepEqual(
    { tag, id, className },
    {
      tag: `x-${"a".repeat(1022)}`,
      id: "\u{1F600}".repeat(1024),
      className: "b".repeat(1024),
    },
  );
});

test("a layer list rejects with the usage error and a marker error", (t) => {
  const pending = runtimeFixture(
    t,
    undefined,
    unavailableMetadata("unavailable"),
    undefined,
    true,
  );
  assert.throws(
    () => pending.runtime.__listLayers(),
    (error) => error === "unavailable",
  );
  const fixture = layerFixture(t, [[inner, null]], `${start(0, inner)}<p></p>`);
  assert.throws(fixture.list, (error) => error === "invalid-boundary");
});

test("a list holds at most 1,000,000 layers and rejects a larger list with limit", () => {
  const HTML = "http://www.w3.org/1999/xhtml";
  // A body of empty `i` elements, with only the members that a walk reads. As
  // in the DOM, the prototype holds them.
  class FakeElement {
    constructor(
      readonly name: string,
      readonly child: FakeElement | null,
      public next: FakeElement | null,
    ) {}
    get nodeType() {
      return 1;
    }
    get namespaceURI() {
      return HTML;
    }
    get localName() {
      return this.name;
    }
    get firstChild() {
      return this.child;
    }
    get nextSibling() {
      return this.next;
    }
    getAttribute() {
      return null;
    }
  }
  const last = new FakeElement("i", null, null);
  let first = last;
  for (let count = 1; count < 1_000_000; count++)
    first = new FakeElement("i", null, first);
  const body = new FakeElement("body", first, null);
  const doc = documentDouble({
    getRootNode: () => doc,
    body,
    defaultView: { Element: FakeElement },
    firstChild: new FakeElement("html", body, null),
  });
  const elements = elementInspection(pageDocument(doc));
  const list = () => elements.__layers({ ranges: [], links: [] }).layers;
  assert.equal(list().length, 1_000_000);
  last.next = new FakeElement("i", null, null);
  assert.throws(list, (error) => error === "limit");
});
