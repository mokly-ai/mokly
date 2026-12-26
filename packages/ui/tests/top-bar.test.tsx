import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { TopBar } from "../src/top-bar/top-bar.js";

import { assertSameElement, assertSameList } from "./dom-assertions.js";

test("the bar names its brand as the shell specs query it, and holds no search", () => {
  const { container } = render(<TopBar />);
  const bar = container.querySelector("header");
  assert.ok(bar);
  assert.equal(bar.className, "mbk-topbar mbk-reset");

  const brand = screen.getByRole("link", { name: "Mokly" });
  assert.equal(brand.getAttribute("href"), "/");
  assert.equal(brand.textContent, "mokly.");
  assertSameElement(screen.queryByRole("searchbox"), null);
  assertSameList(screen.queryAllByRole("button"), []);
});

test("the bar of the shell has no menu button, whatever drawer state it is given", () => {
  // The dock of the compact layout opens the catalogue's sheet, so the bar
  // draws no menu, and the menu's props of an earlier host change nothing.
  const drawers: boolean[] = [];
  for (const drawerOpen of [false, true]) {
    const { container, unmount } = render(
      <TopBar
        drawerOpen={drawerOpen}
        navigationId="root-mb-nav"
        onDrawer={(open) => drawers.push(open)}
      />,
    );
    assertSameElement(container.querySelector("[data-mokly-menu]"), null);
    assertSameElement(
      screen.queryByRole("button", { name: /catalogue navigation/u }),
      null,
    );
    unmount();
  }
  assert.deepEqual(drawers, []);
});

/** Each column of the bar, as its parts in order: a package class or a mark. */
function columns(container: HTMLElement): string[][] {
  const bar = container.querySelector("header");
  assert.ok(bar);
  return [...bar.children].map((column) =>
    [...column.children].map(
      (part) => part.getAttribute("data-part") ?? part.classList[0] ?? "",
    ),
  );
}

test("the bar starts with the brand and ends with the end control", () => {
  const { container } = render(<TopBar end={<span data-part="end" />} />);
  assert.deepEqual(columns(container), [["mbk-brand"], ["end"]]);
  assert.deepEqual(
    [...container.querySelector("header")!.children].map(
      (column) => column.className,
    ),
    ["mbk-topbar-start mbk-reset", "mbk-topbar-end mbk-reset"],
  );
});

test("the host's slots follow the brand, fill the centre column, and follow the end control", () => {
  const { container } = render(
    <TopBar
      end={<span data-part="end" />}
      host={{
        start: <div data-part="host start" />,
        center: <div data-part="host centre" />,
        end: <div data-part="host end" />,
      }}
    />,
  );
  assert.deepEqual(columns(container), [
    ["mbk-brand", "host start"],
    ["host centre"],
    ["end", "host end"],
  ]);
  assert.deepEqual(
    [...container.querySelector("header")!.children].map(
      (column) => column.className,
    ),
    [
      "mbk-topbar-start mbk-reset",
      "mbk-topbar-center mbk-reset",
      "mbk-topbar-end mbk-reset",
    ],
  );
  // The host's start slot follows the brand, so the brand is the mark alone.
  const brand = screen.getByRole("link", { name: "Mokly" });
  assert.equal(brand.textContent, "");
  assertSameElement(brand.querySelector(".mbk-name"), null);
  assert.ok(brand.querySelector(".mbk-mark svg"));
});
