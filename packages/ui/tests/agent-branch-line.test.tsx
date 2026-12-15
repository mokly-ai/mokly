import "./dom.js";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import { AgentBranchLine } from "../src/agent-branch-line/agent-branch-line.js";

import { assertSameElement } from "./dom-assertions.js";

/** The branch line's own stylesheet, which the window applies. */
const STYLES = readFileSync(
  new URL("../src/agent-branch-line/agent-branch-line.css", import.meta.url),
  "utf8",
);

function line(end?: ReactNode) {
  return (
    <AgentBranchLine
      branch="calummoore/lisbon-7k2q-a-very-long-start-branch"
      commits="1 commit"
      end={end}
      from="From"
      glyph={<svg data-glyph="branch" />}
    />
  );
}

test("the branch line names the start branch in code type, then the commits and the end control on their own row", () => {
  const { container } = render(
    line(<button type="button">Open pull request</button>),
  );
  const [from, end] = [...container.firstElementChild!.children];
  assert.equal(
    from?.textContent,
    "From calummoore/lisbon-7k2q-a-very-long-start-branch",
  );
  assert.equal(
    from?.querySelector("code")?.textContent,
    "calummoore/lisbon-7k2q-a-very-long-start-branch",
  );
  // The host's glyph stands in a frame that assistive technology skips.
  assert.equal(
    container
      .querySelector("[data-glyph]")
      ?.parentElement?.getAttribute("aria-hidden"),
    "true",
  );
  assert.equal(end?.textContent, "1 commitOpen pull request");
  assertSameElement(
    end?.lastElementChild,
    screen.getByRole("button", { name: "Open pull request" }),
  );
});

test("the row of the commits keeps one height whether it holds a button or a 44px link", () => {
  const style = document.createElement("style");
  style.textContent = STYLES;
  document.head.append(style);
  try {
    const heights: string[] = [];
    const { container, rerender } = render(
      line(<button type="button">Open pull request</button>),
    );
    const row = () => container.firstElementChild!.lastElementChild!;
    heights.push(getComputedStyle(row()).height);
    rerender(
      line(
        <a href="https://github.com/o/r/pull/7" style={{ minHeight: 44 }}>
          Pull request #7
        </a>,
      ),
    );
    heights.push(getComputedStyle(row()).height);
    rerender(line());
    heights.push(getComputedStyle(row()).height);
    assert.deepEqual(heights, ["30px", "30px", "30px"]);
  } finally {
    style.remove();
  }
});
