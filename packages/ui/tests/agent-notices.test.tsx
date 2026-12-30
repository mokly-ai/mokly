import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import {
  AgentAside,
  AgentLine,
  AgentNotice,
  AgentRefusal,
} from "../src/agent-notices/agent-notices.js";

import { assertSameElement } from "./dom-assertions.js";

test("a notice is a status with its title, its line, the host's rows, actions and details in order", () => {
  render(
    <AgentNotice
      actions={<a href="/settings/agents">Connect Claude</a>}
      detail="Your trial credit is used."
      details={<details>Reference</details>}
      title="Keep going with your own Claude login"
    >
      <ul>
        <li>calummoore/lisbon</li>
      </ul>
    </AgentNotice>,
  );
  const notice = screen.getByRole("status");
  assert.deepEqual(
    [...notice.children].map((part) => part.textContent),
    [
      "Keep going with your own Claude login",
      "Your trial credit is used.",
      "calummoore/lisbon",
      "Connect Claude",
      "Reference",
    ],
  );
  assert.equal(notice.getAttribute("data-frame"), "panel");
});

test("a notice without a line, rows or actions shows its title alone, and a plain notice drops the panel's inset", () => {
  render(<AgentNotice frame="plain" title="Your GitHub sign-in has ended" />);
  const notice = screen.getByRole("status");
  assert.deepEqual(
    [...notice.children].map((part) => part.textContent),
    ["Your GitHub sign-in has ended"],
  );
  assert.equal(notice.getAttribute("data-frame"), "plain");
});

test("a line over the composer is a status with its glyph hidden, its words, its tone and the host's control at its end", () => {
  const { rerender } = render(
    <AgentLine
      action={<a href="/settings/agents/refused">Replace</a>}
      glyph={<svg data-glyph="problem" />}
      tone="warning"
    >
      Your Claude login stopped working
    </AgentLine>,
  );
  const line = screen.getByRole("status");
  assert.deepEqual(
    [...line.children].map((part) => [
      part.textContent,
      part.getAttribute("aria-hidden"),
    ]),
    [
      ["", "true"],
      ["Your Claude login stopped working", null],
      ["Replace", null],
    ],
  );
  assert.equal(line.getAttribute("data-tone"), "warning");
  assert.equal(line.getAttribute("data-action"), "");
  rerender(
    <AgentLine glyph={<svg />}>12 Mokly credits left this month</AgentLine>,
  );
  assertSameElement(screen.getByRole("status"), line);
  assert.equal(line.getAttribute("data-tone"), null);
  assert.equal(line.getAttribute("data-action"), null);
});

test("a line has the panel's frame by default, or none in a host's own frame", () => {
  const { rerender } = render(
    <AgentLine glyph={<svg />}>Agent messages are paused for now</AgentLine>,
  );
  const line = screen.getByRole("status");
  assert.equal(line.getAttribute("data-frame"), "panel");
  rerender(
    <AgentLine frame="plain" glyph={<svg />}>
      Agent messages are paused for now
    </AgentLine>,
  );
  assert.equal(line.getAttribute("data-frame"), "plain");
});

test("an aside stands in the composer's place by default, or above the composer", () => {
  const { container } = render(
    <>
      <AgentAside>Alex runs this session.</AgentAside>
      <AgentAside place="above">Starts a new branch from main</AgentAside>
    </>,
  );
  assert.deepEqual(
    [...container.children].map((aside) => [
      aside.textContent,
      aside.getAttribute("data-place"),
    ]),
    [
      ["Alex runs this session.", "composer"],
      ["Starts a new branch from main", "above"],
    ],
  );
});

test("a refusal frame holds the host's rows above the fragment with its control, and keeps the control's node when the rows go", () => {
  const { container, rerender } = render(
    <AgentRefusal rows={<ul aria-label="Branches running turns" />}>
      <div className="fragment">
        <p role="alert">Two branches are running turns.</p>
        <textarea aria-label="Message Claude" />
      </div>
    </AgentRefusal>,
  );
  const frame = container.firstElementChild;
  assert.equal(frame?.getAttribute("data-frame"), "panel");
  assert.deepEqual(
    [...(frame?.children ?? [])].map((part) =>
      part.getAttribute("aria-label") === null
        ? part.firstElementChild?.className
        : part.getAttribute("aria-label"),
    ),
    ["Branches running turns", "fragment"],
  );
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  rerender(
    <AgentRefusal frame="plain">
      <div className="fragment">
        <p role="alert">Two branches are running turns.</p>
        <textarea aria-label="Message Claude" />
      </div>
    </AgentRefusal>,
  );
  assert.equal(frame?.children.length, 1);
  assert.equal(frame?.getAttribute("data-frame"), "plain");
  assertSameElement(
    screen.getByRole("textbox", { name: "Message Claude" }),
    field,
  );
});
