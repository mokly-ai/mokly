import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen, within } from "@testing-library/react";

import { AgentTurnFoot } from "../src/agent-files/agent-files.js";
import {
  AgentFailure,
  AgentLog,
  AgentNote,
  AgentPrompt,
  AgentReply,
  AgentWorking,
} from "../src/agent-log/agent-log.js";
import { AgentWork } from "../src/agent-work/agent-work.js";

import { assertSameElement } from "./dom-assertions.js";

test("the log is a named region that a keyboard reader can scroll, and keeps its entries in the order of the turn", () => {
  render(
    <AgentLog label="Conversation">
      <AgentPrompt who="You">Make the hero wider</AgentPrompt>
      <AgentWork
        disclosureGlyph={<svg />}
        open={false}
        steps={[{ kind: "message", glyph: <svg />, text: "Looking" }]}
        summary="0 tool calls, 1 message"
        who="Claude"
      />
      <AgentReply
        blocks={[{ kind: "paragraph", parts: ["Done."] }]}
        who="Claude"
      />
      <AgentTurnFoot fileGlyph={<svg />} files={[]} time="1m 48s" />
      <AgentNote>You stopped this turn.</AgentNote>
    </AgentLog>,
  );
  const log = screen.getByRole("region", { name: "Conversation" });
  assert.equal(log.getAttribute("tabindex"), "0");
  assert.deepEqual(
    [...log.firstElementChild!.children].map((entry) => entry.textContent),
    [
      "You: Make the hero wider",
      "0 tool calls, 1 messageClaude: Looking",
      "Claude: Done.",
      "1m 48s",
      "You stopped this turn.",
    ],
  );
});

test("the reply reads its paragraphs and points in order, with each name in code type", () => {
  const { container } = render(
    <AgentReply
      blocks={[
        { kind: "paragraph", parts: ["I made the hero wider."] },
        {
          kind: "list",
          items: [
            ["Changed ", { code: "Button" }, " to primary"],
            [{ code: "hero.css" }, " takes 160px"],
          ],
        },
      ]}
      who="Claude"
    />,
  );
  const reply = container.firstElementChild!;
  assert.deepEqual(
    [...reply.children].map((part) => [part.tagName, part.textContent]),
    [
      ["SPAN", "Claude: "],
      ["P", "I made the hero wider."],
      ["UL", "Changed Button to primaryhero.css takes 160px"],
    ],
  );
  assert.deepEqual(
    [...reply.querySelectorAll("code")].map((name) => name.textContent),
    ["Button", "hero.css"],
  );
});

test("Working announces its word alone and shows its time beside it, and a failed turn is an alert with the host's action and details", () => {
  render(
    <>
      <AgentWorking glyph={<svg />} label="Working" time="1m 12s" />
      <AgentFailure
        action={<button type="button">Try again</button>}
        details={<details>Reference</details>}
        title="Claude couldn’t finish this turn"
      />
    </>,
  );
  // Only the word is announced; the time stays in the line, outside the status.
  const status = screen.getByRole("status");
  assert.equal(status.textContent, "Working");
  assert.equal(status.parentElement?.textContent, "Working1m 12s");
  // Assistive technology can ignore a status inside a busy element.
  assert.ok(!status.closest("[aria-busy]"));
  const failure = screen.getByRole("alert");
  assert.deepEqual(
    [...failure.children].map((part) => part.textContent),
    ["Claude couldn’t finish this turn", "Try again", "Reference"],
  );
  assertSameElement(
    within(failure).getByRole("button", { name: "Try again" }).parentElement,
    failure.children[1],
  );
});
