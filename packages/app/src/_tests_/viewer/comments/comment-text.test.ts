import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CommentText } from "../../../viewer/comments/comment-text";

const drawn = (text: string) =>
  renderToStaticMarkup(createElement(CommentText, null, text));
const links = (text: string) =>
  [...drawn(text).matchAll(/href="([^"]*)"/g)].map(([, href]) => href);

test("an HTTP or HTTPS address opens in a new tab, and the text around it stays", () => {
  assert.equal(
    drawn("See https://mokly.ai/docs.\nThen <b>go</b>."),
    '<div class="comment-text">See <a href="https://mokly.ai/docs" ' +
      'target="_blank" rel="noopener noreferrer nofollow">' +
      "https://mokly.ai/docs</a>.\nThen &lt;b&gt;go&lt;/b&gt;.</div>",
  );
  assert.deepEqual(links("http://a.test and https://b.test/x?y=1#z"), [
    "http://a.test",
    "https://b.test/x?y=1#z",
  ]);
});

test("another scheme stays text", () => {
  assert.deepEqual(
    links("javascript:alert(1) data:text/html,x ftp://a.test mailto:a@b.test"),
    [],
  );
});

test("a bracket of the sentence is no part of the address, and one of the address is", () => {
  assert.deepEqual(
    links('(https://a.test/b) https://a.test/B_(c), https:// "https://q.test"'),
    ["https://a.test/b", "https://a.test/B_(c)", "https://q.test"],
  );
});
