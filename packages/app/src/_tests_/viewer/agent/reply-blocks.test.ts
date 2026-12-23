import assert from "node:assert/strict";
import { test } from "node:test";

import { replyBlocks } from "../../../viewer/agent/reply-blocks";

test("a bold lead-in line, its sentence and its points read as a paragraph and a list", () => {
  const text = [
    "**Mokly server (MCP)**",
    "These tools load on demand:",
    "- **list_entries**: finds an entry.",
    "- **render_entry**: shows one view.",
  ].join("\n");
  assert.deepEqual(replyBlocks(text), [
    {
      kind: "paragraph",
      parts: [
        { strong: ["Mokly server (MCP)"] },
        "\nThese tools load on demand:",
      ],
    },
    {
      kind: "list",
      items: [
        [{ strong: ["list_entries"] }, ": finds an entry."],
        [{ strong: ["render_entry"] }, ": shows one view."],
      ],
    },
  ]);
});

test("headings, numbered and nested lists, tasks, quotes, code and rules keep their kinds", () => {
  const text = [
    "# Top",
    "### Deep",
    "#### Deeper",
    "",
    "3. Third",
    "4. Fourth",
    "   - under it",
    "",
    "- [x] done",
    "- [ ] open",
    "",
    "> *said* ~~not~~",
    "",
    "```ts title",
    "const a = 1 < 2;",
    "```",
    "",
    "---",
  ].join("\n");
  assert.deepEqual(replyBlocks(text), [
    { kind: "heading", level: 1, parts: ["Top"] },
    { kind: "heading", level: 3, parts: ["Deep"] },
    { kind: "heading", level: 3, parts: ["Deeper"] },
    {
      kind: "list",
      start: 3,
      items: [
        ["Third"],
        {
          parts: ["Fourth"],
          blocks: [{ kind: "list", items: [["under it"]] }],
        },
      ],
    },
    { kind: "list", items: [["☑ done"], ["☐ open"]] },
    {
      kind: "quote",
      blocks: [
        {
          kind: "paragraph",
          parts: [{ emphasis: ["said"] }, " ", { struck: ["not"] }],
        },
      ],
    },
    { kind: "code", text: "const a = 1 < 2;", language: "ts" },
    { kind: "rule" },
  ]);
});

test("a table keeps its alignment, and links, references and HTML stay text", () => {
  const text = [
    "| File | Lines |",
    "|:-----|------:|",
    "| `a<b` | [docs](https://mokly.dev?a=1&b=2) |",
    "",
    "Tom &amp; Jerry <b>bold</b> [run](javascript:alert(1))",
  ].join("\n");
  assert.deepEqual(replyBlocks(text), [
    {
      kind: "table",
      align: ["left", "right"],
      head: [["File"], ["Lines"]],
      rows: [
        [
          [{ code: "a<b" }],
          [{ link: "https://mokly.dev?a=1&b=2", parts: ["docs"] }],
        ],
      ],
    },
    {
      kind: "paragraph",
      parts: [
        "Tom & Jerry <b>bold</b> ",
        { link: "javascript:alert(1)", parts: ["run"] },
      ],
    },
  ]);
});

test("a reply that is still streaming draws as far as it goes", () => {
  assert.deepEqual(replyBlocks("Done:\n```sh\nnpm test"), [
    { kind: "paragraph", parts: ["Done:"] },
    { kind: "code", text: "npm test", language: "sh" },
  ]);
  assert.deepEqual(replyBlocks("Widened **the"), [
    { kind: "paragraph", parts: ["Widened **the"] },
  ]);
  assert.deepEqual(replyBlocks(""), []);
});
