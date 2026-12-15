import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  AgentSessionTabs,
  type AgentSessionTab,
} from "../src/agent-session-tabs/agent-session-tabs.js";

import { assertSameElement, assertSameList } from "./dom-assertions.js";

const TABS: readonly AgentSessionTab[] = [
  { key: "wider", title: "Wider hero", glyph: <svg data-glyph="chat" /> },
  { key: "dark", title: "Dark subtitle", glyph: <svg data-glyph="running" /> },
  { key: "draft", title: "Untitled", glyph: <svg data-glyph="chat" /> },
];

const CLOSE = <button type="button">Close Dark subtitle</button>;
const END = <button type="button">New session</button>;

test("the row is a navigation region with a tab for each session, the shown one current with the close control, then the end controls", () => {
  const chosen: string[] = [];
  render(
    <AgentSessionTabs
      close={CLOSE}
      current="dark"
      end={END}
      label="Sessions"
      onSelect={(key) => chosen.push(key)}
      tabs={TABS}
    />,
  );
  const row = screen.getByRole("navigation", { name: "Sessions" });
  const items = within(row).getAllByRole("listitem");
  assert.deepEqual(
    items.map((item) => [
      item.textContent,
      item.querySelector("[data-glyph]")?.getAttribute("data-glyph"),
      item.firstElementChild?.getAttribute("aria-current") ?? null,
    ]),
    [
      ["Wider hero", "chat", null],
      ["Dark subtitleClose Dark subtitle", "running", "true"],
      ["Untitled", "chat", null],
    ],
  );
  // Only the shown tab holds the close control; the end controls end the row.
  assertSameElement(
    items[1]!.lastElementChild,
    screen.getByRole("button", { name: "Close Dark subtitle" }),
  );
  assertSameElement(
    row.lastElementChild?.firstElementChild,
    screen.getByRole("button", { name: "New session" }),
  );
  fireEvent.click(within(row).getByRole("button", { name: "Untitled" }));
  fireEvent.click(within(row).getByRole("button", { name: "Wider hero" }));
  assert.deepEqual(chosen, ["draft", "wider"]);
});

test("a static row draws each tab with an address as a link, the shown one the current page, and a tab without one as a picture", () => {
  render(
    <AgentSessionTabs
      current="wider"
      interactive={false}
      label="Sessions"
      tabs={[
        { ...TABS[0]!, href: "/agent" },
        { ...TABS[1]!, href: "/agent/reader" },
        TABS[2]!,
      ]}
    />,
  );
  const row = screen.getByRole("navigation", { name: "Sessions" });
  assertSameList(within(row).queryAllByRole("button"), []);
  assert.deepEqual(
    within(row)
      .getAllByRole("link")
      .map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
      ]),
    [
      ["Wider hero", "/agent", "page"],
      ["Dark subtitle", "/agent/reader", null],
    ],
  );
  assert.equal(
    within(row).getByRole("img", { name: "Untitled" }).tagName,
    "SPAN",
  );
});
