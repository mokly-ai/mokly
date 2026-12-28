import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen, within } from "@testing-library/react";

import { TopBar } from "../src/top-bar/top-bar.js";

import { assertSameElement, assertSameList } from "./dom-assertions.js";

function bar(container: HTMLElement): HTMLElement {
  const header = container.querySelector("header");
  assert.ok(header);
  return header;
}

test("the brand links to its address, and to the catalogue home without one", () => {
  const { rerender } = render(<TopBar />);
  assert.equal(
    screen.getByRole("link", { name: "Mokly" }).getAttribute("href"),
    "/",
  );
  rerender(<TopBar brandHref="../home/" />);
  const brand = screen.getByRole("link", { name: "Mokly" });
  assert.equal(brand.getAttribute("href"), "../home/");
  assert.equal(brand.className, "mbk-brand mbk-reset");
  assert.equal(brand.textContent, "mokly.");
});

test("a bar that is not interactive draws its brand as a picture", () => {
  const { container } = render(
    <TopBar end={<span data-end="" />} interactive={false} />,
  );
  const header = bar(container);
  // No control in the bar acts without a script, and the bar draws no menu,
  // as the shell's bar does.
  assertSameList(within(header).queryAllByRole("button"), []);
  assertSameList(within(header).queryAllByRole("link"), []);
  assertSameElement(header.querySelector("[data-mokly-menu]"), null);
  const brand = within(header).getByRole("img", { name: "Mokly" });
  assert.equal(brand.className, "mbk-brand mbk-reset");
  assert.equal(brand.textContent, "mokly.");
  // The end control ends the bar's end column, which ends the bar.
  assert.ok(
    header.lastElementChild?.lastElementChild?.hasAttribute("data-end"),
  );
});

test("a bar that is not interactive keeps the address it is given", () => {
  render(<TopBar brandHref="../home/" interactive={false} />);
  assert.equal(
    screen.getByRole("link", { name: "Mokly" }).getAttribute("href"),
    "../home/",
  );
  assertSameList(screen.queryAllByRole("img"), []);
});
