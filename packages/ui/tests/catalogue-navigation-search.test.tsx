import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  CatalogueNavigation,
  type NavigationSearch,
} from "../src/catalogue-navigation/catalogue-navigation.js";

import { assertNotSameElement, assertSameElement } from "./dom-assertions.js";
import { column } from "./navigation-fixture.js";

function search(fields: Partial<NavigationSearch> = {}): NavigationSearch {
  return { id: "root-mb-search", open: false, ...fields };
}

function field(): HTMLInputElement {
  const input = document.querySelector("[data-mokly-search]");
  assert.ok(input instanceof HTMLInputElement);
  return input;
}

function row(): Element {
  const element = field().closest(".mbk-search-row");
  assert.ok(element);
  return element;
}

function toggle(): HTMLElement {
  return screen.getByRole("button", { name: "Search catalogue" });
}

/** A column whose host keeps the open state that the search asks for. */
function Host({
  asked = [],
  open: first = false,
}: {
  asked?: boolean[];
  open?: boolean;
}) {
  const [open, setOpen] = useState(first);
  return (
    <CatalogueNavigation
      {...column({
        search: search({
          onOpenChange: (next) => {
            asked.push(next);
            setOpen(next);
          },
          open,
        }),
      })}
    />
  );
}

test("the toggle ends the column's head, and the field's row stands between the head and the filter", () => {
  const { container, rerender } = render(
    <CatalogueNavigation
      {...column({
        filter: { count: 2, status: "ready", view: "all" },
        search: search({ query: "hom" }),
      })}
    />,
  );
  const nav = container.querySelector("nav");
  assert.ok(nav);
  assert.deepEqual(
    [...nav.children].slice(0, 3).map((part) => part.classList[0]),
    ["mbk-nav-head", "mbk-search-row", "mbk-nav-filter"],
  );
  assertSameElement(
    nav.querySelector(".mbk-nav-head")?.lastElementChild?.lastElementChild,
    toggle(),
  );
  assert.equal(toggle().getAttribute("aria-controls"), "root-mb-search");
  assert.equal(toggle().getAttribute("aria-expanded"), "false");
  // A closed row stays mounted and hides its field.
  assert.equal(row().hasAttribute("hidden"), true);
  assertSameElement(screen.queryByRole("searchbox"), null);
  assert.equal(field().id, "root-mb-search");
  assert.equal(field().value, "hom");
  assert.equal(field().placeholder, "Search");

  rerender(<CatalogueNavigation {...column()} />);
  assertSameElement(nav.querySelector("[data-mokly-search]"), null);
  assertSameElement(
    screen.queryByRole("button", { name: "Search catalogue" }),
    null,
  );
});

test("the toggle opens the search on its field, and each way to close it returns focus to the toggle", () => {
  const asked: boolean[] = [];
  render(<Host asked={asked} />);
  const closes: [string, () => void][] = [
    ["Escape", () => fireEvent.keyDown(field(), { key: "Escape" })],
    [
      "Escape on Close search",
      () =>
        fireEvent.keyDown(
          screen.getByRole("button", { name: "Close search" }),
          { key: "Escape" },
        ),
    ],
    [
      "Close search",
      () =>
        fireEvent.click(screen.getByRole("button", { name: "Close search" })),
    ],
    ["the toggle", () => fireEvent.click(toggle())],
  ];
  for (const [name, close] of closes) {
    fireEvent.click(toggle());
    assert.equal(row().hasAttribute("hidden"), false, name);
    assert.equal(toggle().getAttribute("aria-expanded"), "true", name);
    assertSameElement(document.activeElement, field());
    // A key other than Escape keeps it open.
    fireEvent.keyDown(field(), { key: "Enter" });
    assert.equal(row().hasAttribute("hidden"), false, name);
    close();
    assert.equal(row().hasAttribute("hidden"), true, name);
    assertSameElement(document.activeElement, toggle());
  }
  assert.deepEqual(
    asked,
    closes.flatMap(() => [true, false]),
  );
});

test("a search that the host opens leaves focus where it is", () => {
  const { rerender } = render(
    <CatalogueNavigation {...column({ search: search() })} />,
  );
  rerender(
    <CatalogueNavigation {...column({ search: search({ open: true }) })} />,
  );
  assert.equal(row().hasAttribute("hidden"), false);
  assertNotSameElement(document.activeElement, field());
});

test("Escape of an input method's composition keeps the search open", () => {
  const asked: boolean[] = [];
  render(<Host asked={asked} open />);
  fireEvent.keyDown(field(), { isComposing: true, key: "Escape" });
  assert.deepEqual(asked, []);
});

test("Escape in the field leaves an open tag picker to the host", () => {
  const asked: boolean[] = [];
  render(
    <CatalogueNavigation
      {...column({
        search: search({
          onOpenChange: (open) => asked.push(open),
          open: true,
          tagPickerOpen: true,
        }),
      })}
    />,
  );
  assert.equal(fireEvent.keyDown(field(), { key: "Escape" }), true);
  assert.deepEqual(asked, []);
});

test("an Escape that another handler took keeps the search open", () => {
  const asked: boolean[] = [];
  const { container } = render(<Host asked={asked} open />);
  const take = (event: Event) => event.preventDefault();
  container.addEventListener("keydown", take, { capture: true });
  fireEvent.keyDown(field(), { key: "Escape" });
  assert.deepEqual(asked, []);
});

test("each typed search text reaches the callback in order", () => {
  const queries: string[] = [];
  render(
    <CatalogueNavigation
      {...column({
        search: search({
          onSearch: (query) => queries.push(query),
          open: true,
          query: "",
        }),
      })}
    />,
  );
  fireEvent.change(field(), { target: { value: "ho" } });
  fireEvent.change(field(), { target: { value: "home" } });
  assert.deepEqual(queries, ["ho", "home"]);
});

test("without a query the field keeps its own text", () => {
  const node = <CatalogueNavigation {...column({ search: search() })} />;
  assert.doesNotMatch(renderToStaticMarkup(node), /<input[^>]* value=/);
  render(node);
  fireEvent.change(field(), { target: { value: "card" } });
  assert.equal(field().value, "card");
});

test("the tag picker and Close search end the field", () => {
  render(
    <CatalogueNavigation
      {...column({
        search: search({ open: true, tagPicker: <span data-picker="" /> }),
      })}
    />,
  );
  const parts = [...row().firstElementChild!.children];
  assert.deepEqual(
    parts.map((part) => part.tagName.toLowerCase()),
    ["svg", "input", "span", "button"],
  );
  assert.ok(parts[2]?.hasAttribute("data-picker"));
  assert.equal(parts[3]?.getAttribute("aria-label"), "Close search");
});

test("the tooltip and the search's controls name the search keys only while the keys open the search", () => {
  const keys = () =>
    [toggle(), field()].map((part) => part.getAttribute("aria-keyshortcuts"));
  const { rerender } = render(
    <CatalogueNavigation {...column({ search: search() })} />,
  );
  assert.equal(toggle().title, "Search catalogue");
  assert.deepEqual(keys(), [null, null]);
  assertSameElement(row().querySelector("kbd"), null);
  for (const [shortcut, title] of [
    ["command", "Search catalogue (⌘K)"],
    ["control", "Search catalogue (Ctrl K)"],
  ] as const) {
    rerender(
      <CatalogueNavigation {...column({ search: search({ shortcut }) })} />,
    );
    assert.equal(toggle().title, title);
    assert.deepEqual(keys(), ["Control+K Meta+K /", "Control+K Meta+K /"]);
  }
  rerender(
    <CatalogueNavigation
      {...column({
        search: search({ shortcut: "control", singleKeys: false }),
      })}
    />,
  );
  assert.deepEqual(keys(), ["Control+K Meta+K", "Control+K Meta+K"]);
});

test("the search field shows its platform's key hint before the tag picker", () => {
  const node = (shortcut: NavigationSearch["shortcut"], operable = true) => (
    <CatalogueNavigation
      {...column({
        operable,
        search: search({
          open: true,
          shortcut,
          tagPicker: <span data-picker="" />,
        }),
      })}
    />
  );
  const { rerender } = render(node("command"));
  const hint = () => {
    const element = row().querySelector("kbd");
    assert.ok(element);
    return element;
  };
  assert.equal(hint().getAttribute("aria-hidden"), "true");
  assert.equal(hint().textContent, "K");
  assert.equal(hint().firstElementChild?.tagName.toLowerCase(), "svg");
  assertSameElement(hint().previousElementSibling, field());
  assert.ok(hint().nextElementSibling?.hasAttribute("data-picker"));
  rerender(node("control"));
  assert.equal(hint().textContent, "Ctrl K");
  assertSameElement(hint().querySelector("svg"), null);
  rerender(node("command", false));
  assert.equal(hint().textContent, "K");
  assert.equal(field().getAttribute("aria-keyshortcuts"), null);
});
