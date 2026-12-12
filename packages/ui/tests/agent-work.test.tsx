import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render } from "@testing-library/react";

import {
  AgentThread,
  AgentWork,
  type AgentWorkStep,
} from "../src/agent-work/agent-work.js";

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

/** A subagent's thread, read only, with its steps and its reply. */
function thread(
  open: boolean,
  kind: string | undefined,
  title: string,
  onOpenChange?: (open: boolean) => void,
) {
  return (
    <AgentThread
      disclosureGlyph={glyph("disclosure")}
      glyph={glyph("agent")}
      kind={kind}
      onOpenChange={onOpenChange}
      open={open}
      reply={[
        { kind: "paragraph", parts: ["The button is in ", { code: "a.tsx" }] },
      ]}
      steps={STEPS.slice(0, 2)}
      summary="2 tool calls"
      title={title}
      who="Claude"
    />
  );
}

test("a thread step holds the host's thread in the work's list, in the place of its start", () => {
  const { container } = render(
    <AgentWork
      disclosureGlyph={glyph("disclosure")}
      open
      steps={[
        STEPS[0]!,
        { kind: "thread", thread: <span data-thread="child" /> },
        STEPS[1]!,
      ]}
      summary="2 tool calls"
      who="Claude"
    />,
  );
  const items = [...container.querySelector("ul")!.children];
  assert.deepEqual(
    items.map((item) => [
      item.textContent,
      item.querySelector("[data-thread]")?.getAttribute("data-thread"),
    ]),
    [
      ["Readsrc/a.tsx", undefined],
      ["", "child"],
      ["SearchedHero", undefined],
    ],
  );
});

test("a thread's line names it with its glyph and count, and its list holds its steps, then its reply", () => {
  const { container, rerender } = render(
    thread(true, "Subagent", "Find the hero"),
  );
  const line = () => container.querySelector("summary")!;
  assert.equal(line().textContent, "Subagent: Find the hero, 2 tool calls");
  assert.deepEqual(
    [...line().querySelectorAll("[data-glyph]")].map((shape) =>
      shape.getAttribute("data-glyph"),
    ),
    ["disclosure", "agent"],
  );
  assert.deepEqual(
    [...container.querySelector("ul")!.children].map(
      (item) => item.textContent,
    ),
    ["Readsrc/a.tsx", "SearchedHero", "Claude: The button is in a.tsx"],
  );
  assert.equal(container.querySelectorAll("button, input").length, 0);
  // A title that says what the thread is hears no word before it.
  rerender(thread(true, undefined, "Subagent"));
  assert.equal(line().textContent, "Subagent, 2 tool calls");
});

test("the host holds a thread's fold, and hears each toggle of the reader", () => {
  const toggles: boolean[] = [];
  const fold = (open: boolean) =>
    thread(open, "Subagent", "Find the hero", (next) => toggles.push(next));
  const { container, rerender } = render(fold(false));
  const details = container.querySelector("details")!;
  assert.equal(details.open, false);
  rerender(fold(true));
  assert.equal(details.open, true);
  toggles.length = 0;
  // The window reports a toggle as the reader closes the disclosure.
  details.open = false;
  assert.deepEqual(toggles, [false]);
});

/**
 * A work, open, that holds a thread, open, that holds a thread, closed, with
 * the toggles that each fold's host hears, and the three disclosures from the
 * outside in.
 */
function nestedFolds() {
  const heard = { work: [] as boolean[], outer: [] as boolean[] };
  const inner: boolean[] = [];
  const innerThread = thread(false, "Subagent", "Read the button", (next) =>
    inner.push(next),
  );
  const outerThread = (
    <AgentThread
      disclosureGlyph={glyph("disclosure")}
      glyph={glyph("agent")}
      onOpenChange={(next) => heard.outer.push(next)}
      open
      steps={[STEPS[0]!, { kind: "thread", thread: innerThread }]}
      summary="1 tool call"
      title="Find the hero"
      who="Claude"
    />
  );
  const { container } = render(
    <AgentWork
      disclosureGlyph={glyph("disclosure")}
      onOpenChange={(next) => heard.work.push(next)}
      open
      steps={[STEPS[0]!, { kind: "thread", thread: outerThread }]}
      summary="1 tool call"
      who="Claude"
    />,
  );
  const folds = [...container.querySelectorAll("details")];
  assert.equal(folds.length, 3);
  return { folds, heard: { ...heard, inner } };
}

test("a reader's toggle of a nested thread reaches only the host of that thread", () => {
  const { folds, heard } = nestedFolds();
  // The window reports a toggle as the reader opens the innermost thread.
  folds[2]!.open = true;
  assert.deepEqual(heard, { work: [], outer: [], inner: [true] });
});

test("a toggle event that agrees with each fold's open state reaches no host", () => {
  const { folds, heard } = nestedFolds();
  for (const fold of folds) fireEvent(fold, new Event("toggle"));
  assert.deepEqual(heard, { work: [], outer: [], inner: [] });
});
