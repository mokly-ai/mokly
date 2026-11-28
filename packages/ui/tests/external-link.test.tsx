import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { ExternalLink } from "../src/external-link/external-link.js";
import { CanvasIcon } from "../src/icons/canvas-icons.js";

const STORY =
  "https://storybook.example.com/storybook/?path=/story/example-menu--collapsed";

/** The words, the external-link icon, and the label of a new tab, in order. */
function content(): string {
  const icon = renderToStaticMarkup(<CanvasIcon name="external" size={12} />);
  return `Open in Storybook${icon}<span class="mbk-external-link-note mbk-reset"> (opens in a new tab)</span>`;
}

test("a link that leaves the catalogue opens its address in a new tab without a referrer", () => {
  assert.equal(
    renderToStaticMarkup(
      <ExternalLink href={STORY}>Open in Storybook</ExternalLink>,
    ),
    `<a class="mbk-external-link mbk-reset" href="${STORY}" rel="noreferrer" target="_blank">${content()}</a>`,
  );
  render(<ExternalLink href={STORY}>Open in Storybook</ExternalLink>);
  const link = screen.getByRole("link", {
    name: "Open in Storybook (opens in a new tab)",
  });
  assert.deepEqual(
    ["href", "target", "rel"].map((name) => link.getAttribute(name)),
    [STORY, "_blank", "noreferrer"],
  );
});

test("a static depiction draws the link as a picture that opens nothing and takes no keyboard stop", () => {
  assert.equal(
    renderToStaticMarkup(<ExternalLink>Open in Storybook</ExternalLink>),
    `<a class="mbk-external-link mbk-reset">${content()}</a>`,
  );
  const { container } = render(<ExternalLink>Open in Storybook</ExternalLink>);
  assert.deepEqual(
    screen.queryAllByRole("link").map((element) => element.textContent),
    [],
  );
  assert.equal(container.textContent, "Open in Storybook (opens in a new tab)");
});
