import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  InspectHead,
  InspectRationale,
} from "../src/inspect-panel/inspect-head.js";
import {
  InspectFold,
  InspectPanel,
  InspectSection,
} from "../src/inspect-panel/inspect-panel.js";
import { InspectVariants } from "../src/inspect-panel/inspect-variants.js";
import { MetadataPath } from "../src/metadata-row/metadata-row.js";

test("the head names the entry, its kind and its status, then its description and rows", () => {
  render(
    <InspectHead
      component
      description="A shared action."
      status={<span>Changed</span>}
      title="Action"
    >
      <p>Path row</p>
    </InspectHead>,
  );
  const head = screen.getByRole("region", { name: "Details" });
  assert.equal(
    within(head).getByRole("heading", { level: 2 }).textContent,
    "Action",
  );
  assert.equal(
    head.textContent,
    "ActionComponentChangedA shared action.Path row",
  );
});

test("while the detail loads, Loading description… stands where the description goes, as a status that the host can focus", () => {
  const status: (HTMLElement | null)[] = [];
  const content: (HTMLElement | null)[] = [];
  render(
    <InspectHead
      component
      contentRef={(element) => {
        content.push(element);
      }}
      description="A shared action."
      focusRef={(element) => {
        status.push(element);
      }}
      pending="loading"
      status={<span>Changed</span>}
      title="Action"
    >
      <p>Path row</p>
    </InspectHead>,
  );
  const head = screen.getByRole("region", { name: "Details" });
  assert.equal(
    head.textContent,
    "ActionComponentChangedLoading description…Path row",
  );
  const line = within(head).getByRole("status");
  assert.equal(line.textContent, "Loading description…");
  assert.equal(status.length === 1 && status[0] === line, true);
  assert.equal(line.tabIndex, -1);
  // The text has not arrived, so nothing stands for it yet.
  assert.deepEqual(
    content.map((element) => element?.tagName),
    [],
  );
});

test("when the text arrives after Loading description…, the description is a new element that takes the content ref", () => {
  const content: (HTMLElement | null)[] = [];
  const head = (pending?: "loading") => (
    <InspectHead
      contentRef={(element) => {
        content.push(element);
      }}
      description="A shared action."
      focusRef={() => undefined}
      pending={pending}
      title="Action"
    />
  );
  const { rerender } = render(head("loading"));
  const line = screen.getByRole("status");
  rerender(head());
  const description = screen.getByText("A shared action.");
  // The line leaves the page, so the host's focus can move to the text.
  assert.deepEqual(
    {
      lineConnected: line.isConnected,
      sameElement: description === line,
      status: screen.queryByRole("status"),
    },
    { lineConnected: false, sameElement: false, status: null },
  );
  assert.equal(content.length === 1 && content[0] === description, true);
});

test("after the detail failed, the head says so where the description goes, and Try again loads it again", () => {
  let retries = 0;
  render(
    <InspectHead onRetry={() => (retries += 1)} pending="failed" title="Action">
      <p>Path row</p>
    </InspectHead>,
  );
  const head = screen.getByRole("region", { name: "Details" });
  assert.equal(
    within(head).getByRole("alert").textContent,
    "Description couldn’t be loaded.",
  );
  assert.equal(
    head.textContent,
    "ActionDescription couldn’t be loaded.Try againPath row",
  );
  fireEvent.click(within(head).getByRole("button", { name: "Try again" }));
  assert.equal(retries, 1);
  assert.match(
    renderToStaticMarkup(
      <InspectHead pending="failed" retryHref="../loading/" title="Action" />,
    ),
    /<p class="mbk-reset" role="alert">Description couldn’t be loaded\.<\/p><a class="mbk-text-button mbk-reset" href="\.\.\/loading\/">Try again<\/a>/u,
  );
});

test("once the text arrives, the description takes the content ref, or the title of an entry without one", () => {
  const described: (HTMLElement | null)[] = [];
  render(
    <InspectHead
      contentRef={(element) => {
        described.push(element);
      }}
      description="A shared action."
      title="Action"
    />,
  );
  const untitled: (HTMLElement | null)[] = [];
  render(
    <InspectHead
      contentRef={(element) => {
        untitled.push(element);
      }}
      description=""
      title="Guide"
    />,
  );
  assert.deepEqual(
    [...described, ...untitled].map((element) => [
      element?.tagName,
      element?.textContent,
      element?.tabIndex,
    ]),
    [
      ["P", "A shared action.", -1],
      ["H2", "Guide", -1],
    ],
  );
});

test("a section names itself with its count, and the rationale names the entry's kind", () => {
  render(
    <InspectPanel>
      <InspectRationale noun="screen" text="It anchors the catalogue." />
      <InspectSection count={4} label="Frames">
        <p>Filter</p>
      </InspectSection>
    </InspectPanel>,
  );
  assert.equal(
    screen.getByRole("region", { name: "Why this screen" }).textContent,
    "Why this screenIt anchors the catalogue.",
  );
  assert.equal(screen.getByRole("heading", { name: "Frames 4" }).tagName, "H3");
});

test("a folded section is a closed native disclosure with its count, which keeps its state", () => {
  const { container } = render(
    <InspectFold count={2} name="usage" title="Usage">
      <p>Used by</p>
    </InspectFold>,
  );
  const fold = container.querySelector("details")!;
  assert.equal(fold.open, false);
  assert.equal(fold.getAttribute("data-inspect-section"), "usage");
  assert.equal(fold.querySelector("summary")?.textContent, "Usage 2");
  fold.open = true;
  fireEvent(fold, new Event("toggle"));
  assert.equal(fold.open, true);
  assert.equal(within(fold).getByText("Used by").tagName, "P");
});

test("the variants list links each variant, a set's chooses one, and the current one is checked", () => {
  const chosen: string[] = [];
  render(
    <>
      <InspectVariants
        variants={[
          { current: true, href: "/view/welcome/", key: "w", label: "Welcome" },
          {
            current: false,
            href: "/view/welcome/empty/",
            key: "e",
            label: "Empty",
          },
        ]}
      />
      <InspectVariants
        variants={[
          {
            current: false,
            key: "a",
            label: "Action",
            onChoose: () => chosen.push("a"),
          },
          {
            current: true,
            key: "d",
            label: "Disabled",
            onChoose: () => chosen.push("d"),
          },
          { current: false, key: "p", label: "Picture" },
        ]}
      />
    </>,
  );
  const [links, set] = screen.getAllByRole("region", { name: "Variants" });
  assert.deepEqual(
    within(links!)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("aria-current")]),
    [
      ["Welcome", "page"],
      ["Empty", null],
    ],
  );
  assert.equal(within(links!).getByRole("heading").textContent, "Variants 2");
  const buttons = within(set!).getAllByRole("button");
  assert.deepEqual(
    buttons.map((button) => button.getAttribute("aria-pressed")),
    ["false", "true"],
  );
  fireEvent.click(buttons[0]!);
  assert.deepEqual(chosen, ["a"]);
  assert.equal(within(set!).getByText("Picture").tagName, "SPAN");
});

test("a changed variant carries the changed dot and its word, and an unchanged one neither", () => {
  render(
    <InspectVariants
      variants={[
        { current: true, href: "/view/home/", key: "h", label: "Home" },
        {
          changed: true,
          current: false,
          href: "/view/home/empty/",
          key: "e",
          label: "Empty",
        },
      ]}
    />,
  );
  const [home, empty] = screen.getAllByRole("link");
  assert.equal(home!.querySelector("[data-inspect-variant-changed]"), null);
  assert.equal(home!.textContent, "Home");
  assert.ok(empty!.querySelector("[data-inspect-variant-changed]"));
  assert.equal(empty!.textContent, "EmptyChanged");
});

test("a path's folder segments are breadcrumbs: a link, a reveal, then text", () => {
  const revealed: string[] = [];
  const { container } = render(
    <MetadataPath
      segments={[
        { href: "/view/example/", text: "example" },
        {
          folder: "example/screens",
          onReveal: () => revealed.push("screens"),
          text: "screens",
        },
        { text: "welcome" },
      ]}
    />,
  );
  assert.equal(container.textContent, "example/screens/welcome");
  assert.equal(
    screen.getByRole("link", { name: "example" }).getAttribute("href"),
    "/view/example/",
  );
  fireEvent.click(screen.getByRole("button", { name: "screens" }));
  assert.deepEqual(revealed, ["screens"]);
  assert.equal(container.querySelectorAll("wbr").length, 2);
});
