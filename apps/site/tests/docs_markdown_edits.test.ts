import assert from "node:assert/strict";
import test from "node:test";

import { markdownToMdast } from "satteri";

import { markdownCopy } from "../src/docs/markdown-copy.js";
import { copyMarkdownBody } from "../src/docs/markdown-source.js";

const ORIGIN = "https://docs.example.test";
const GUIDE = {
  kind: "guide" as const,
  source: "start/example.md",
  title: "Example",
  description: "A guide with links and code.",
};
const LEAD = "# Example\n\nA guide with links and code.\n\n";
const TABLE = "| Plan | Info |\n| --- | --- |\n";

for (const [name, source, expected] of [
  [
    "a link wraps across quote lines and keeps the quote markers",
    "> [Install](\n> /docs/start/install/)\n",
    "> [Install](\n> https://docs.example.test/docs/start/install/)\n",
  ],
  [
    "an image wraps in a nested quote inside a list item",
    "- A list\n\n  > > ![Icon](\n  > >   /brand/icon.png)\n",
    "- A list\n\n  > > ![Icon](\n  > >   https://docs.example.test/brand/icon.png)\n",
  ],
  [
    "a link definition wraps across nested quote lines",
    '> > [mark]:\n> >   </brand/mark.svg> "Brand mark"\n',
    '> > [mark]:\n> >   <https://docs.example.test/brand/mark.svg> "Brand mark"\n',
  ],
  [
    "a Markdown link keeps its escaped pipe and the next table cell",
    TABLE + "| [Price](/pricing/?plan=a\\|b) | Details |\n",
    TABLE +
      "| [Price](https://docs.example.test/pricing/?plan=a\\|b) | Details |\n",
  ],
  [
    "wrapped HTML link and image attributes keep their quote markers",
    '> <a\n>   href=\n>   "/pricing/"><img\n>   src="/brand/icon.png"></a>\n',
    '> <a\n>   href=\n>   "https://docs.example.test/pricing/"><img\n>   src="https://docs.example.test/brand/icon.png"></a>\n',
  ],
  [
    "an HTML href in a table keeps the pipe escape and the URL path",
    TABLE + '| <a href="/pricing/a\\|b">Price</a> | Details |\n',
    TABLE +
      '| <a href="https://docs.example.test/pricing/a\\|b">Price</a> | Details |\n',
  ],
] as const) {
  test(name, () => {
    assert.equal(markdownCopy(GUIDE, source, ORIGIN), LEAD + expected);
  });
}

for (const [name, source, expected, blocks] of [
  [
    "a comment separates two lists",
    "1. First procedure\n\n<!-- New procedure -->\n\n1. Second procedure\n",
    "1. First procedure\n\n<!-- -->\n\n1. Second procedure\n",
    ["list", "html", "list"],
  ],
  [
    "a comment separates a list from an indented command",
    "- Run this command\n<!-- Example boundary -->\n\n    printf '*test*'\n    <!-- Comment in code -->\n",
    "- Run this command\n<!-- -->\n\n    printf '*test*'\n    <!-- Comment in code -->\n",
    ["list", "html", "code"],
  ],
  [
    "a comment with trailing text keeps its HTML block",
    "Before.\n\n<!-- Comment text --> more\n\nAfter.\n",
    "Before.\n\n<!-- --> more\n\nAfter.\n",
    ["paragraph", "html", "paragraph"],
  ],
  [
    "a comment that opens the body disappears",
    "\n<!-- Opening comment -->\n\n<!-- Another opening comment -->\n\nOpening paragraph.\n",
    "Opening paragraph.\n",
    ["paragraph"],
  ],
  [
    "an inline comment keeps a paragraph from becoming a heading",
    "#<!-- Comment text --> Plain text\n",
    "#<!-- --> Plain text\n",
    ["paragraph"],
  ],
] as const) {
  test(name, () => {
    const copy = markdownCopy(GUIDE, source, ORIGIN);
    assert.equal(copy, LEAD + expected);
    assert.deepEqual(
      markdownToMdast(copy)
        .children.slice(2)
        .map((node) => node.type),
      blocks,
    );
  });
}

test("a standalone comment becomes one marker while a fenced comment keeps its lines", () => {
  const fence = [
    "```html",
    "<!-- Keep this comment. -->",
    "",
    "",
    "",
    "<p>Example</p>",
    "```",
    "",
  ];
  const source = [
    "Before.",
    "",
    "  <!-- A comment",
    "  on two lines -->  ",
    "",
    "After.",
    "",
    ...fence,
  ].join("\r\n");

  assert.equal(
    markdownCopy(GUIDE, source, ORIGIN),
    LEAD +
      ["Before.", "", "  <!-- -->  ", "", "After.", "", ...fence].join("\r\n"),
  );
});

test("a parser failure keeps the source body and warns with the guide path", (t) => {
  const stderr = t.mock.method(process.stderr, "write", () => true);
  const body = "[Pricing](/pricing/)\n<!-- Authored comment -->\n";

  const copy = copyMarkdownBody(
    "---\ntitle: Example\n---\n\n" + body,
    GUIDE,
    (href) => ORIGIN + href,
    () => {
      throw new Error("parser failed");
    },
  );

  assert.equal(copy, body);
  assert.deepEqual(
    stderr.mock.calls.map((call) => call.arguments),
    [["site:docs warning for start/example.md: parser failed\n"]],
  );
});
