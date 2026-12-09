import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import { AgentWork, type AgentWorkStep } from "../src/agent-work/agent-work.js";

/** A host glyph that names its tool. */
function glyph(name: string) {
  return <svg data-glyph={name} />;
}

const STEPS: readonly AgentWorkStep[] = [
  {
    kind: "call",
    tool: "read",
    glyph: glyph("read"),
    verb: "Read",
    target: "src/a.tsx",
  },
  {
    kind: "call",
    tool: "search",
    glyph: glyph("search"),
    verb: "Searched",
    target: "Hero",
  },
  { kind: "message", glyph: glyph("message"), text: "The hero is narrow." },
  {
    kind: "call",
    tool: "read",
    glyph: glyph("read"),
    verb: "Read",
    target: "src/b.css",
  },
  {
    kind: "call",
    tool: "edit",
    glyph: glyph("edit"),
    verb: "Edited",
    target: "src/b.css",
  },
];

test("the fold's line gives its words and one glyph for each tool in the order of first use", () => {
  const { container } = render(
    <AgentWork
      disclosureGlyph={glyph("disclosure")}
      open={false}
      steps={STEPS}
      summary="4 tool calls, 1 message"
      who="Claude"
    />,
  );
  const line = container.querySelector("summary")!;
  assert.equal(line.textContent, "4 tool calls, 1 message");
  assert.deepEqual(
    [...line.querySelectorAll("[data-glyph]")].map((shape) =>
      shape.getAttribute("data-glyph"),
    ),
    ["disclosure", "read", "search", "edit"],
  );
  assert.deepEqual(
    [...line.children].map((part) => part.getAttribute("aria-hidden")),
    ["true", null, null],
  );
});

test("the fold lists every step in order, a message with the agent's name for assistive technology", () => {
  const { container } = render(
    <AgentWork
      disclosureGlyph={glyph("disclosure")}
      open
      steps={STEPS}
      summary="4 tool calls, 1 message"
      who="Claude"
    />,
  );
  assert.equal(container.querySelector("details")!.open, true);
  assert.deepEqual(
    [...container.querySelectorAll("li")].map((step) => [
      step.textContent,
      step.querySelector("[data-glyph]")?.getAttribute("data-glyph"),
    ]),
    [
      ["Readsrc/a.tsx", "read"],
      ["SearchedHero", "search"],
      ["Claude: The hero is narrow.", "message"],
      ["Readsrc/b.css", "read"],
      ["Editedsrc/b.css", "edit"],
    ],
  );
});

test("the host closes the fold of an ended turn, and hears each toggle of the reader", () => {
  const toggles: boolean[] = [];
  const fold = (open: boolean) => (
    <AgentWork
      disclosureGlyph={glyph("disclosure")}
      onOpenChange={(next) => toggles.push(next)}
      open={open}
      steps={STEPS}
      summary="4 tool calls, 1 message"
      who="Claude"
    />
  );
  const { container, rerender } = render(fold(true));
  const details = container.querySelector("details")!;
  rerender(fold(false));
  assert.equal(details.open, false);
  toggles.length = 0;
  // The window reports a toggle as the reader opens the disclosure.
  details.open = true;
  assert.deepEqual(toggles, [true]);
});
