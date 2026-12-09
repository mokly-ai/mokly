import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import {
  AgentAside,
  AgentLine,
  AgentNotice,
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
