import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  UsageList,
  UsageStatus,
  type UsageRow,
} from "../src/usage-list/usage-list.js";

import { assertSameElement } from "./dom-assertions.js";

function row(title: string, overrides: Partial<UsageRow> = {}): UsageRow {
  return {
    href: `/view/${title.toLowerCase()}/?viewport=desktop&scheme=light&instance=a`,
    id: JSON.stringify([title.toLowerCase(), false]),
    key: title,
    kind: "screen",
    removed: false,
    title,
    use: { direct: true, instances: 1 },
    ...overrides,
  };
}

const rows = (length: number) =>
  Array.from({ length }, (_, index) => row(`Row ${index + 1}`));

const titles = (scope: ParentNode = document) =>
  Array.from(
    scope.querySelectorAll(".mbk-usage-title"),
    (title) => title.textContent,
  );

/** The heading of each list, with its count. */
const headings = () =>
  screen.getAllByRole("heading").map((heading) => heading.textContent);

test("each consumer is one link over its glyph, its title and its instances", () => {
  render(
    <UsageList
      affected={[]}
      usedBy={[
        row("Home"),
        row("Farewell", {
          id: '["farewell",true]',
          kind: "component",
          removed: true,
          use: { direct: false, instances: 3 },
        }),
        row("Invite someone", { kind: "use-case", use: undefined }),
      ]}
    />,
  );
  const items = screen.getAllByRole("listitem");
  assert.deepEqual(
    items.map((item) => ({
      id: item.getAttribute("data-usage-link"),
      children: Array.from(item.children, (child) => child.tagName),
      href: item.querySelector("a")?.getAttribute("href"),
      glyphs: item.querySelectorAll("a > svg").length,
      title: item.querySelector(".mbk-usage-title")?.textContent,
      shown: item.querySelector(".mbk-usage-use")?.textContent,
      read: item.querySelector(".mbk-usage-use-text")?.textContent,
    })),
    [
      {
        id: '["home",false]',
        children: ["A"],
        href: "/view/home/?viewport=desktop&scheme=light&instance=a",
        glyphs: 1,
        title: "Home",
        shown: "1×",
        read: "1 instance",
      },
      {
        id: '["farewell",true]',
        children: ["A"],
        href: "/view/farewell/?viewport=desktop&scheme=light&instance=a",
        glyphs: 1,
        title: "Farewell · Removed",
        shown: "nested · 3×",
        read: "Nested use, 3 instances",
      },
      {
        id: '["invite someone",false]',
        children: ["A"],
        href: "/view/invite someone/?viewport=desktop&scheme=light&instance=a",
        glyphs: 1,
        title: "Invite someone",
        shown: undefined,
        read: undefined,
      },
    ],
  );
  const glyphs = items.map((item) => item.querySelector("svg")?.outerHTML);
  assert.equal(new Set(glyphs).size, 3);
  assert.equal(
    items[0]?.querySelector(".mbk-usage-use")?.getAttribute("aria-hidden"),
    "true",
  );
});

test("a row without an address is a picture, which adds no link", () => {
  render(
    <UsageList affected={[]} usedBy={[row("Home", { href: undefined })]} />,
  );
  assertSameElement(screen.queryByRole("link"), null);
  assert.deepEqual(titles(), ["Home"]);
});

test("Used by always shows, and the affected consumers show only when there are some", () => {
  const { rerender } = render(<UsageList affected={[]} usedBy={[]} />);
  assert.deepEqual(headings(), ["Used by"]);
  assert.ok(screen.getByText("No recorded consumers."));
  rerender(
    <UsageList affected={[row("Welcome")]} usedBy={[row("A"), row("B")]} />,
  );
  assert.deepEqual(headings(), [
    "Used by 2",
    "Affected screens and components 1",
  ]);
  const affected = document.querySelector('[data-inspect-section="affected"]');
  assert.ok(affected);
  assert.deepEqual(titles(affected), ["Welcome"]);
});

test("a list of five rows shows them all, without Show all", () => {
  render(<UsageList affected={[]} usedBy={rows(5)} />);
  assert.equal(titles().length, 5);
  assertSameElement(screen.queryByRole("button"), null);
});

test("a longer list shows its first five rows, and Show all shows the rest", () => {
  render(<UsageList affected={rows(7)} usedBy={rows(6)} />);
  const list = (name: string) => {
    const section = document.querySelector<HTMLElement>(
      `[data-inspect-section="${name}"]`,
    );
    assert.ok(section);
    return section;
  };
  const usedBy = list("used-by");
  const affected = list("affected");
  assert.deepEqual(titles(usedBy), [
    "Row 1",
    "Row 2",
    "Row 3",
    "Row 4",
    "Row 5",
  ]);
  fireEvent.click(within(usedBy).getByRole("button", { name: "Show all 6" }));
  assert.equal(titles(usedBy).length, 6);
  assert.equal(titles(affected).length, 5);
  assert.ok(within(affected).getByRole("button", { name: "Show all 7" }));
  fireEvent.click(within(usedBy).getByRole("button", { name: "Show fewer" }));
  assert.equal(titles(usedBy).length, 5);
});

test("a static depiction links Show all to the document that shows every row", () => {
  const { rerender } = render(
    <UsageList affected={[]} toggleHref="../all/" usedBy={rows(6)} />,
  );
  assert.equal(
    screen.getByRole("link", { name: "Show all 6" }).getAttribute("href"),
    "../all/",
  );
  rerender(
    <UsageList
      affected={[]}
      initiallyExpanded
      key="all"
      toggleHref="../long/"
      usedBy={rows(6)}
    />,
  );
  assert.equal(titles().length, 6);
  assert.equal(
    screen.getByRole("link", { name: "Show fewer" }).getAttribute("href"),
    "../long/",
  );
});

test("a row keeps its link element, and the focus on it, while its key stays", () => {
  const { rerender } = render(
    <UsageList affected={[]} usedBy={[row("Home")]} />,
  );
  const link = screen.getByRole("link", { name: /^Home/ });
  link.focus();
  rerender(
    <UsageList
      affected={[]}
      usedBy={[row("Home", { href: "/view/home/?comparison=side" })]}
    />,
  );
  assertSameElement(screen.getByRole("link", { name: /^Home/ }), link);
  assert.equal(link.getAttribute("href"), "/view/home/?comparison=side");
  assertSameElement(document.activeElement, link);
});

test("the section loads in a status, and a failed load offers Try again", () => {
  const { rerender } = render(<UsageStatus status="loading" />);
  assert.deepEqual(headings(), ["Used by"]);
  assert.equal(screen.getByRole("status").textContent, "Loading usage…");
  assertSameElement(screen.queryByRole("button"), null);
  let retries = 0;
  rerender(<UsageStatus onRetry={() => (retries += 1)} status="failed" />);
  assert.deepEqual(headings(), ["Used by"]);
  assert.equal(
    screen.getByRole("alert").textContent,
    "Usage couldn’t be loaded.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.equal(retries, 1);
});

test("a static depiction's failed load links Try again to its address, with the text button's look", () => {
  assert.match(
    renderToStaticMarkup(
      <UsageStatus retryHref="../loading/" status="failed" />,
    ),
    /<a class="mbk-text-button mbk-reset" href="\.\.\/loading\/">Try again<\/a>/,
  );
});

test("an unchecked catalogue says that usage is unavailable until it is checked", () => {
  render(<UsageStatus status="unchecked" />);
  assert.deepEqual(headings(), ["Used by"]);
  assert.ok(
    screen.getByText(
      "Usage is unavailable until the catalogue has been checked.",
    ),
  );
});
