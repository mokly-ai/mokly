import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { RetryFocus } from "../src/shell/retry_focus.js";
import { StageDelivery } from "../src/shell/stage_delivery.js";

test("a failed detail names the entry and offers one retry", () => {
  const retry = () => undefined;
  for (const [kind, noun] of [
    ["screen", "screen"],
    ["component", "component"],
    ["page", "page"],
    ["document", "document"],
    ["use-case", "user flow"],
  ] as const) {
    const html = renderToStaticMarkup(
      <StageDelivery
        delivery={{ status: "failed", retry }}
        focus={new RetryFocus()}
        kind={kind}
      />,
    );
    assert.match(
      html,
      new RegExp(`<h2 class="mbk-reset">This ${noun} could not be shown</h2>`),
    );
    assert.match(
      html,
      /The catalogue is still available while you try again\./,
    );
    assert.equal(html.match(/<button/g)?.length, 1);
    assert.match(html, />Try again<\/button>/);
  }
});
