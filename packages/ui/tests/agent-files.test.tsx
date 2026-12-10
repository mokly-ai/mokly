import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  AgentDiff,
  AgentTurnFoot,
  type AgentChangedFile,
} from "../src/agent-files/agent-files.js";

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

test("the diff is a region named by the file's path, with its counts in words and each line marked by its kind", () => {
  render(
    <AgentDiff
      added={1}
      counts="1 added, 1 removed"
      lines={[
        { kind: "same", text: "  <Hero>" },
        { kind: "del", text: '-   <Button tone="secondary">' },
        { kind: "add", text: '+   <Button tone="primary">' },
      ]}
      path="src/screens/home.tsx"
      removed={1}
    />,
  );
  const diff = screen.getByRole("region", { name: "src/screens/home.tsx" });
  const head = diff.firstElementChild!;
  assert.equal(
    head.textContent,
    "src/screens/home.tsx+1−1, 1 added, 1 removed",
  );
  assert.deepEqual(
    [...head.querySelectorAll("[aria-hidden]")].map((mark) => mark.textContent),
    ["+1", "−1"],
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
    ],
  );
});
