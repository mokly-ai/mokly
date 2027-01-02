import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, useState, type Ref } from "react";

import {
  PanelHostTabBody,
  PanelTabBody,
  PanelTabs,
  type PanelStripTab,
} from "../src/panel-tabs/panel-tabs.js";

import { assertSameElement } from "./dom-assertions.js";

const TABS = [
  { id: "inspect", label: "Inspect" },
  { id: "browse", label: "Browse" },
] as const;

/** A host that holds the selected tab and records each choice. */
function Host({
  chosen,
  selectedRef,
}: {
  chosen: PanelStripTab[];
  selectedRef?: Ref<HTMLButtonElement>;
}) {
  const [selected, setSelected] = useState<PanelStripTab>("inspect");
  return (
    <>
      <PanelTabs
        onSelect={(tab) => {
          chosen.push(tab);
          setSelected(tab);
        }}
        panelId={(tab) => `body-${tab}`}
        selected={selected}
        selectedRef={selectedRef}
        tabId={(tab) => `tab-${tab}`}
        tabs={TABS}
      />
      {TABS.map(({ id }) => (
        <PanelTabBody
          hidden={id !== selected}
          id={`body-${id}`}
          key={id}
          labelledBy={`tab-${id}`}
        >
          {id}
        </PanelTabBody>
      ))}
    </>
  );
}

test("the strip is a tab list named Panel whose selected tab names its panel", () => {
  render(<Host chosen={[]} />);
  const list = screen.getByRole("tablist", { name: "Panel" });
  const tabs = within(list).getAllByRole("tab");
  assert.deepEqual(
    tabs.map((tab) => [tab.textContent, tab.getAttribute("aria-selected")]),
    [
      ["Inspect", "true"],
      ["Browse", "false"],
    ],
  );
  assert.deepEqual(
    tabs.map((tab) => tab.tabIndex),
    [0, -1],
  );
  const panel = screen.getByRole("tabpanel", { name: "Inspect" });
  assert.equal(panel.textContent, "inspect");
  assert.equal(tabs[1]?.getAttribute("aria-controls"), "body-browse");
  // The body of a tab that is not selected stays mounted and hidden.
  assert.equal(
    document.getElementById("body-browse")?.hasAttribute("hidden"),
    true,
  );
  // Each label keeps the width of its bold form.
  assert.equal(
    tabs[1]?.querySelector("[data-text]")?.getAttribute("data-text"),
    "Browse",
  );
});

test("the arrow keys select the next tab and wrap, and Home and End the ends", () => {
  const chosen: PanelStripTab[] = [];
  render(<Host chosen={chosen} />);
  const tab = (name: string) => screen.getByRole("tab", { name });
  tab("Inspect").focus();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "End", "Home"])
    fireEvent.keyDown(document.activeElement!, { key });
  assert.deepEqual(chosen, [
    "browse",
    "inspect",
    "browse",
    "browse",
    "inspect",
  ]);
  assertSameElement(document.activeElement, tab("Inspect"));
  fireEvent.click(tab("Browse"));
  assert.equal(tab("Browse").getAttribute("aria-selected"), "true");
  assert.deepEqual(chosen.at(-1), "browse");
});

test("the strip lists a host's tabs after Inspect and Browse in the host's order, and the keys and a press reach each", () => {
  const chosen: PanelStripTab[] = [];
  // A host's id is free text, such as one with quotes.
  const notes = 'notes "draft"';
  const tabs = [
    ...TABS,
    { id: "agent", label: "Agent" },
    { id: notes, label: "Notes" },
  ] as const;
  // The host makes an element id of each tab's id.
  const safe = (tab: PanelStripTab) => encodeURIComponent(tab);
  const strip = (selected: PanelStripTab) => (
    <PanelTabs
      onSelect={(tab) => chosen.push(tab)}
      panelId={(tab) => `body-${safe(tab)}`}
      selected={selected}
      tabId={(tab) => `tab-${safe(tab)}`}
      tabs={tabs}
    />
  );
  const { rerender } = render(strip("inspect"));
  const list = screen.getByRole("tablist", { name: "Panel" });
  assert.deepEqual(
    within(list)
      .getAllByRole("tab")
      .map((tab) => [
        tab.textContent,
        tab.id,
        tab.getAttribute("aria-controls"),
      ]),
    [
      ["Inspect", "tab-inspect", "body-inspect"],
      ["Browse", "tab-browse", "body-browse"],
      ["Agent", "tab-agent", "body-agent"],
      ["Notes", "tab-notes%20%22draft%22", "body-notes%20%22draft%22"],
    ],
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: "Inspect" }), {
    key: "End",
  });
  assertSameElement(
    document.activeElement,
    screen.getByRole("tab", { name: "Notes" }),
  );
  fireEvent.click(screen.getByRole("tab", { name: "Agent" }));
  rerender(strip("agent"));
  assert.equal(
    screen.getByRole("tab", { name: "Agent" }).getAttribute("aria-selected"),
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: "Agent" }), {
    key: "ArrowRight",
  });
  assertSameElement(
    document.activeElement,
    screen.getByRole("tab", { name: "Notes" }),
  );
  rerender(strip(notes));
  // From the last host tab, the next tab wraps to Inspect.
  fireEvent.keyDown(screen.getByRole("tab", { name: "Notes" }), {
    key: "ArrowRight",
  });
  assert.deepEqual(chosen, [notes, "agent", notes, "inspect"]);
});

test("a tab body that mounts hidden starts at its top when it first shows, and keeps its place afterwards", () => {
  const body = (hidden: boolean) => (
    <PanelTabBody hidden={hidden} id="body" labelledBy="tab">
      content
    </PanelTabBody>
  );
  const { container, rerender } = render(body(true));
  const panel = container.querySelector<HTMLElement>("#body")!;
  // Firefox gives the box of a new body the place of an earlier one.
  panel.scrollTop = 200;
  rerender(body(false));
  assert.equal(panel.scrollTop, 0);
  panel.scrollTop = 120;
  rerender(body(true));
  rerender(body(false));
  assert.equal(panel.scrollTop, 120);
});

test("the host's tab body holds the host's content in the hostTab slot, which the host receives", () => {
  const slot = createRef<HTMLDivElement>();
  const { rerender } = render(
    <>
      <span id="tab-host">Agent</span>
      <PanelHostTabBody id="body-host" labelledBy="tab-host" slotRef={slot}>
        <button type="button">Send</button>
      </PanelHostTabBody>
    </>,
  );
  const body = screen.getByRole("tabpanel", { name: "Agent" });
  assert.equal(body.id, "body-host");
  assertSameElement(slot.current?.parentElement, body);
  assert.equal(slot.current?.getAttribute("data-mokly-slot"), "hostTab");
  // The slot's container carries no reset class, because the content stays
  // the host's.
  assert.equal(slot.current?.className, "");
  assertSameElement(
    screen.getByRole("button", { name: "Send" }).parentElement,
    slot.current,
  );
  rerender(
    <>
      <span id="tab-host">Agent</span>
      <PanelHostTabBody
        hidden
        id="body-host"
        labelledBy="tab-host"
        slotRef={slot}
      >
        <button type="button">Send</button>
      </PanelHostTabBody>
    </>,
  );
  // A hidden body stays mounted with the host's content.
  assert.equal(
    document.getElementById("body-host")?.hasAttribute("hidden"),
    true,
  );
  assert.equal(slot.current?.textContent, "Send");
});

test("the host's ref holds the selected tab's button, also after a choice", () => {
  const selectedRef = createRef<HTMLButtonElement>();
  render(<Host chosen={[]} selectedRef={selectedRef} />);
  const tab = (name: string) => screen.getByRole("tab", { name });
  assertSameElement(selectedRef.current, tab("Inspect"));
  fireEvent.click(tab("Browse"));
  assertSameElement(selectedRef.current, tab("Browse"));
});

test("a host callback ref gets the selected tab's button once, and its cleanup runs when another tab is chosen", () => {
  const calls: string[] = [];
  const selectedRef = (button: HTMLButtonElement | null) => {
    calls.push(`attach ${button?.textContent ?? "null"}`);
    return () => {
      calls.push(`cleanup ${button?.textContent ?? "null"}`);
    };
  };
  render(<Host chosen={[]} selectedRef={selectedRef} />);
  fireEvent.click(screen.getByRole("tab", { name: "Browse" }));
  assert.deepEqual(calls, [
    "attach Inspect",
    "cleanup Inspect",
    "attach Browse",
  ]);
});
