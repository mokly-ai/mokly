import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent } from "@testing-library/react";
import type { ReactNode } from "react";

import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { EntryRightPanel } from "../src/shell/right_panel.js";
import { useShellStore } from "../src/shell/store_context.js";

import {
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import {
  instanceKey,
  reference,
  sessionFixture,
} from "./frame_inspection_fixture.js";

/** The selected and the shown tab that the store holds, as the last render read them. */
let stored: { selected: string; shown: string | undefined } | undefined;

/** The frame registry of the shell, as the last render read it. */
let registry: ShellFrameRegistry | undefined;

function Probe() {
  const { state } = useShellStore();
  stored = { selected: state.panelTab, shown: state.panelShown };
  registry = useOptionalShellFrameRegistry();
  return null;
}

/** The right panel of one entry, with the tabs that it has besides Browse. */
function panel(tabs: { inspect?: boolean }, settled = true): ReactNode {
  return (
    <>
      <EntryRightPanel
        browse={<p>Entry</p>}
        inspect={tabs.inspect ? <p>Selection</p> : undefined}
        settled={settled}
      />
      <Probe />
    </>
  );
}

/** The labels of the tabs, and the text of the body that shows. */
function shown(container: HTMLElement) {
  const tabs = [...container.querySelectorAll('[role="tab"]')];
  const bodies = [...container.querySelectorAll('[role="tabpanel"]')];
  return {
    selected: tabs
      .filter((tab) => tab.getAttribute("aria-selected") === "true")
      .map((tab) => tab.textContent),
    tabs: tabs.map((tab) => tab.textContent),
    visible: bodies
      .filter((body) => !body.hasAttribute("hidden"))
      .map((body) => body.textContent),
  };
}

/** Click the tab with the label `name`. */
function choose(container: HTMLElement, name: string) {
  const tab = [...container.querySelectorAll('[role="tab"]')].find(
    (candidate) => candidate.textContent === name,
  );
  assert.ok(tab, name);
  act(() => {
    fireEvent.click(tab);
  });
}

test("the panel opens on Browse, with Browse and then Inspect, and tells the store which tab it shows", (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const view = renderInShell(
    adapter,
    "product/browse/home",
    panel({ inspect: true }),
  );
  assert.deepEqual(shown(view.container), {
    selected: ["Browse"],
    tabs: ["Browse", "Inspect"],
    visible: ["Entry"],
  });
  assert.deepEqual(stored, { selected: "browse", shown: "browse" });
  choose(view.container, "Inspect");
  assert.deepEqual(shown(view.container).visible, ["Selection"]);
  assert.deepEqual(stored, { selected: "inspect", shown: "inspect" });
  view.unmount();
});

test("in the Browse tab, a host's highlight leaves its frames in mode off, and Inspect gives them mode highlight", async (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const view = renderInShell(
    adapter,
    "product/browse/home",
    panel({ inspect: true }),
  );
  let session!: ReturnType<typeof sessionFixture>;
  act(() => {
    session = sessionFixture(registry!, "page");
  });
  await act(async () => {
    await registry!.inspection.highlightInstance(reference(session), [session]);
  });
  const off = { keys: [], mode: "off" };
  const highlighted = { keys: [instanceKey("page")], mode: "highlight" };
  assert.deepEqual(session.presentations.at(-1), off, "Browse");
  choose(view.container, "Inspect");
  assert.deepEqual(session.presentations.at(-1), highlighted, "Inspect");
  choose(view.container, "Browse");
  assert.deepEqual(session.presentations.at(-1), off, "Browse again");
  // Without a panel no tab shows, so the highlight keeps its own mode.
  view.rerender(<Probe />);
  assert.deepEqual(session.presentations.at(-1), highlighted, "no panel");
  view.unmount();
});

test("an entry without inspection has Browse alone", (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const view = renderInShell(adapter, "product/browse/home", panel({}));
  assert.deepEqual(shown(view.container), {
    selected: ["Browse"],
    tabs: ["Browse"],
    visible: ["Entry"],
  });
  view.unmount();
});

test("the selected tab survives while the shell does not know an entry's tabs, and Browse returns once it knows the entry lacks it", async (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const view = renderInShell(
    adapter,
    "product/browse/home",
    panel({ inspect: true }),
  );
  choose(view.container, "Inspect");
  assert.deepEqual(shown(view.container).visible, ["Selection"]);

  // Until the shell knows, an entry without Inspect shows Browse and keeps
  // the stored tab, so an entry with Inspect opens on Inspect again. The
  // store names the shown tab for the dock meanwhile.
  view.rerender(panel({}, false));
  assert.deepEqual(shown(view.container), {
    selected: ["Browse"],
    tabs: ["Browse"],
    visible: ["Entry"],
  });
  assert.deepEqual(stored, { selected: "inspect", shown: "browse" });
  view.rerender(panel({ inspect: true }));
  assert.deepEqual(shown(view.container).selected, ["Inspect"]);

  // Once the shell knows that the entry has none, Browse is selected.
  await act(async () => view.rerender(panel({})));
  assert.deepEqual(stored, { selected: "browse", shown: "browse" });
  view.rerender(panel({ inspect: true }));
  assert.deepEqual(shown(view.container).selected, ["Browse"]);
  view.unmount();
});
