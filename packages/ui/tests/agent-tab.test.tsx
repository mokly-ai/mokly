import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { AgentTab, AgentTabState } from "../src/agent-tab/agent-tab.js";

import { assertSameElement } from "./dom-assertions.js";

test("the tab's status stands before any word, is the same element when it says one, and shows nothing to a sighted reader", () => {
  const { rerender } = render(<AgentTab>Log</AgentTab>);
  const status = screen.getByRole("status");
  assert.equal(status.textContent, "");
  rerender(
    <AgentTab head={<p>Sessions</p>} status="Working">
      Log
    </AgentTab>,
  );
  assertSameElement(screen.getByRole("status"), status);
  assert.equal(status.textContent, "Working");
  assert.ok(status.classList.contains("mbk-agent-hidden"));
});

test("the tab's column holds the head, the body and the foot in order, and leaves out an absent head and foot", () => {
  const { container, rerender } = render(
    <AgentTab foot={<p>Composer</p>} head={<p>Sessions</p>}>
      <p>Log</p>
    </AgentTab>,
  );
  const column = container.firstElementChild!;
  assert.deepEqual(
    [...column.children].map((part) => part.textContent),
    ["", "Sessions", "Log", "Composer"],
  );
  rerender(
    <AgentTab>
      <p>Log</p>
    </AgentTab>,
  );
  assert.deepEqual(
    [...column.children].map((part) => part.textContent),
    ["", "Log"],
  );
});

test("the body's state shows its glyph to no assistive technology, its title as a heading, its line and its action", () => {
  const { container, rerender } = render(
    <AgentTabState
      action={<a href="/billing">Open billing</a>}
      detail="Ask an owner to change the plan."
      glyph={<svg data-glyph="agent" />}
      title="New session"
    />,
  );
  const heading = screen.getByRole("heading", { name: "New session" });
  const card = heading.parentElement!;
  assert.deepEqual(
    [...card.children].map((part) => part.textContent),
    ["", "New session", "Ask an owner to change the plan.", "Open billing"],
  );
  assert.equal(card.firstElementChild?.getAttribute("aria-hidden"), "true");
  assertSameElement(
    card.lastElementChild?.firstElementChild,
    screen.getByRole("link", { name: "Open billing" }),
  );
  rerender(
    <AgentTabState glyph={<svg />} title="No sessions on this branch" />,
  );
  assert.deepEqual(
    [...container.querySelector("section")!.children].map(
      (part) => part.textContent,
    ),
    ["", "No sessions on this branch"],
  );
});
