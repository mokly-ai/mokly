import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  AgentDiff,
  AgentTurnFoot,
  type AgentChangedFile,
} from "../src/agent-files/agent-files.js";

import { assertSameElement } from "./dom-assertions.js";

const FILES: readonly AgentChangedFile[] = [
  {
    key: "home",
    name: "home.tsx",
    added: 1,
    removed: 1,
    label: "home.tsx, 1 added, 1 removed",
  },
  {
    key: "hero",
    name: "hero.css",
    added: 3,
    removed: 0,
    label: "hero.css, 3 added, 0 removed",
  },
];

test("the foot gives the turn's time, then a toggle chip for each file with its counts, pressed while its diff shows", () => {
  const asked: (string | undefined)[] = [];
  render(
    <AgentTurnFoot
      fileGlyph={<svg data-glyph="file" />}
      files={FILES}
      onOpenFile={(key) => asked.push(key)}
      openFile="hero"
      time="1m 48s"
    />,
  );
  const chips = within(screen.getByRole("list")).getAllByRole("button");
  assert.deepEqual(
    chips.map((chip) => [
      chip.getAttribute("aria-label"),
      chip.textContent,
      chip.getAttribute("aria-pressed"),
    ]),
    [
      ["home.tsx, 1 added, 1 removed", "home.tsx+1−1", "false"],
      ["hero.css, 3 added, 0 removed", "hero.css+3−0", "true"],
    ],
  );
  // A chip asks for its file's diff, and the pressed chip asks to close it.
  fireEvent.click(chips[0]!);
  fireEvent.click(chips[1]!);
  assert.deepEqual(asked, ["home", undefined]);
});

// Catches "+0 −0" on the chip of a changed binary file, which reads as a file
// with no change, and a chip that drops a count while the other is not 0.
test("a chip shows no counts for a file with no added and no removed line, and both counts while either one is not 0", () => {
  render(
    <AgentTurnFoot
      fileGlyph={<svg data-glyph="file" />}
      files={[
        {
          key: "hero",
          name: "hero.png",
          added: 0,
          removed: 0,
          label: "hero.png",
        },
        {
          key: "notes",
          name: "notes.md",
          added: 0,
          removed: 2,
          label: "notes.md, 0 added, 2 removed",
        },
      ]}
      time="46s"
    />,
  );
  const chips = within(screen.getByRole("list")).getAllByRole("button");
  assert.deepEqual(
    chips.map((chip) => chip.textContent),
    ["hero.png", "notes.md+0−2"],
  );
});

// Catches a line drawn without its kind, and a hunk's head drawn as a line of
// the file, which the stylesheet would tint as an edit, or left out, which
// runs two distant edits together.
test("the diff is a region named by the file's path, with its counts in words and each line marked by its kind, a later hunk's head as its own kind", () => {
  render(
    <AgentDiff
      body={{
        kind: "lines",
        counts: { added: 2, removed: 1, label: "2 added, 1 removed" },
        lines: [
          { kind: "same", text: "  <Hero>" },
          { kind: "del", text: '-   <Button tone="secondary">' },
          { kind: "add", text: '+   <Button tone="primary">' },
          { kind: "hunk", text: "@@ -31,3 +31,4 @@ export function Home() {" },
          { kind: "add", text: "+  <Footer />" },
        ],
      }}
      path="src/screens/home.tsx"
    />,
  );
  const diff = screen.getByRole("region", { name: "src/screens/home.tsx" });
  const head = diff.firstElementChild!;
  assert.equal(
    head.textContent,
    "src/screens/home.tsx+2−1, 2 added, 1 removed",
  );
  assert.deepEqual(
    [...head.querySelectorAll("[aria-hidden]")].map((mark) => mark.textContent),
    ["+2", "−1"],
  );
  assert.deepEqual(
    [...diff.querySelectorAll("pre > code")].map((line) => [
      line.getAttribute("data-line"),
      line.textContent,
    ]),
    [
      ["same", "  <Hero>"],
      ["del", '-   <Button tone="secondary">'],
      ["add", '+   <Button tone="primary">'],
      ["hunk", "@@ -31,3 +31,4 @@ export function Home() {"],
      ["add", "+  <Footer />"],
    ],
  );
});

test("the read's wait holds the host's content in the place of the counts and in the frame of one line", () => {
  render(
    <AgentDiff
      body={{
        kind: "waiting",
        counts: "Reading the diff…",
        line: <span data-placeholder="line" />,
      }}
      path="src/screens/home.tsx"
    />,
  );
  const diff = screen.getByRole("region", { name: "src/screens/home.tsx" });
  const [head, body] = [...diff.children];
  assert.equal(head!.textContent, "src/screens/home.tsx" + "Reading the diff…");
  const lines = body!.querySelectorAll(".mbk-agent-diff-line");
  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.querySelectorAll("[data-placeholder]").length, 1);
  assert.equal(diff.querySelectorAll("[data-line]").length, 0);
});

test("a diff without lines says why in their place, with no counts and no alert", () => {
  render(
    <AgentDiff
      body={{ kind: "note", text: "This is a binary file." }}
      path="public/hero.png"
    />,
  );
  const diff = screen.getByRole("region", { name: "public/hero.png" });
  assert.deepEqual(
    [...diff.children].map((part) => part.textContent),
    ["public/hero.png", "This is a binary file."],
  );
  assertSameElement(screen.queryByRole("alert"), null);
});

test("a failed read is an alert in place of the lines, with the host's action and details", () => {
  render(
    <AgentDiff
      body={{
        kind: "failure",
        title: "The diff couldn’t load",
        action: <button type="button">Try again</button>,
        details: <details data-details="" />,
      }}
      path="src/screens/home.tsx"
    />,
  );
  const diff = screen.getByRole("region", { name: "src/screens/home.tsx" });
  assert.equal(diff.firstElementChild!.textContent, "src/screens/home.tsx");
  const alert = within(diff).getByRole("alert");
  assert.equal(
    alert.querySelector(".mbk-agent-failure-title")!.textContent,
    "The diff couldn’t load",
  );
  within(alert).getByRole("button", { name: "Try again" });
  assert.equal(alert.querySelectorAll("[data-details]").length, 1);
});
