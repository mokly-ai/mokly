import assert from "node:assert/strict";
import test from "node:test";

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

test("a standalone comment loses its line ending while a fenced comment keeps its lines", () => {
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
    LEAD + ["Before.", "", "", "After.", "", ...fence].join("\r\n"),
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
