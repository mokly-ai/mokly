import assert from "node:assert/strict";
import test from "node:test";

import { parseFragment } from "parse5";

import { markerAttributes } from "../packages/mokly/src/sidecar/marker-attributes.js";

/** The read of `main`: the parse5 attributes of the text in a start tag. */
function parsedAttributes(text: string): Record<string, string> {
  const node = parseFragment(`<i ${text}></i>`).childNodes[0];
  if (!node || !("attrs" in node)) throw new Error("invalid marker");
  return Object.fromEntries(
    node.attrs.map((attribute) => [attribute.name, attribute.value]),
  );
}

const key = "4f9c0a7e".repeat(8);
const props = "0b1d2e3f".repeat(8);

const cases: {
  name: string;
  text: string;
  expected: Record<string, string>;
}[] = [
  {
    name: "an instance start",
    text: `id="r-3" path="ui/button" instance="${key}" props="${props}"`,
    expected: { id: "r-3", path: "ui/button", instance: key, props },
  },
  { name: "an end", text: 'id="r-3"', expected: { id: "r-3" } },
  {
    name: "a slot start",
    text: 'id="r-4" instance="r-3" name="body"',
    expected: { id: "r-4", instance: "r-3", name: "body" },
  },
  {
    name: "an escaped slot name",
    text: 'id="r-4" instance="r-3" name="a&amp;b &quot;c&quot; &lt;d&gt;"',
    expected: { id: "r-4", instance: "r-3", name: 'a&b "c" <d>' },
  },
  {
    name: "an escaped entity in a slot name",
    text: 'name="&amp;quot;"',
    expected: { name: "&quot;" },
  },
  {
    name: "an ignore start with a material key",
    text: `id="hero" key="${key}"`,
    expected: { id: "hero", key },
  },
  {
    name: "a link start",
    text: 'id="r-9" to="mock:ui/button#primary-state"',
    expected: { id: "r-9", to: "mock:ui/button#primary-state" },
  },
  { name: "an empty value", text: 'name=""', expected: { name: "" } },
  {
    name: "raw angle brackets and punctuation in a value",
    text: 'name="<x> !#$%\'()*+,-./:;=?@[\\]^_`{|}~"',
    expected: { name: "<x> !#$%'()*+,-./:;=?@[\\]^_`{|}~" },
  },
  {
    name: "a name that Object.prototype holds",
    text: 'constructor="x"',
    expected: { constructor: "x" },
  },
  { name: "single quotes", text: "id='r-1'", expected: { id: "r-1" } },
  { name: "an unquoted value", text: "id=r-1", expected: { id: "r-1" } },
  { name: "an uppercase name", text: 'ID="r-1"', expected: { id: "r-1" } },
  { name: "a digit in a name", text: 'data1="x"', expected: { data1: "x" } },
  {
    name: "two spaces between attributes",
    text: 'id="r-1"  path="x"',
    expected: { id: "r-1", path: "x" },
  },
  {
    name: "a tab between attributes",
    text: 'id="r-1"\tpath="x"',
    expected: { id: "r-1", path: "x" },
  },
  {
    name: "no space between attributes",
    text: 'id="r-1"path="x"',
    expected: { id: "r-1", path: "x" },
  },
  {
    name: "a repeated name keeps the first value",
    text: 'id="a" id="b"',
    expected: { id: "a" },
  },
  { name: "a leading space", text: ' id="r-1"', expected: { id: "r-1" } },
  { name: "a trailing space", text: 'id="r-1" ', expected: { id: "r-1" } },
  {
    name: "a closing bracket after a value",
    text: 'id="r-1">x',
    expected: { id: "r-1" },
  },
  { name: "a slash after a value", text: 'id="r-1"/', expected: { id: "r-1" } },
  { name: "an empty text", text: "", expected: {} },
  { name: "a name without a value", text: '="x"', expected: { '="x"': "" } },
  {
    name: "another named entity",
    text: 'name="&nbsp;x"',
    expected: { name: " x" },
  },
  {
    name: "an uppercase entity",
    text: 'name="&AMP;"',
    expected: { name: "&" },
  },
  {
    name: "numeric entities",
    text: 'name="&#34;x&#x26;"',
    expected: { name: '"x&' },
  },
  {
    name: "an entity without a semicolon",
    text: 'name="&amp"',
    expected: { name: "&" },
  },
  {
    name: "a short entity without a semicolon",
    text: 'name="&lt"',
    expected: { name: "<" },
  },
  {
    name: "an entity name followed by a letter",
    text: 'name="&ampx;"',
    expected: { name: "&ampx;" },
  },
  {
    name: "a bare ampersand",
    text: 'name="a & b"',
    expected: { name: "a & b" },
  },
  { name: "non-ASCII text", text: 'name="é中"', expected: { name: "é中" } },
  {
    name: "a NUL character",
    text: 'name="a\u0000b"',
    expected: { name: "a�b" },
  },
  {
    name: "a carriage return",
    text: 'name="a\rb"',
    expected: { name: "a\nb" },
  },
];

test("marker attributes equal the parse5 read of main for each case", () => {
  for (const { name, text, expected } of cases) {
    assert.deepEqual(parsedAttributes(text), expected, `parse5: ${name}`);
    assert.deepEqual(markerAttributes(text), expected, name);
  }
});

test("marker attributes reject an unterminated value as main does", () => {
  assert.throws(() => parsedAttributes('id="r-1'), /^Error: invalid marker$/);
  assert.throws(() => markerAttributes('id="r-1'), /^Error: invalid marker$/);
});
