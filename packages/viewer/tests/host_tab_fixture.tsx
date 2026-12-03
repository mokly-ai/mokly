/**
 * An embedded `MoklyViewer` on the fixture home screen in a happy-dom
 * document, for the host tab tests. Its frames mount through a recording
 * adapter, and the home screen's details hold ready usage, so a click in a
 * frame selects the usage's instance. The host's tab is the Agent tab.
 */

import type { TestContext } from "node:test";

import { act, render, within } from "@testing-library/react";

import type { FrameAdapter, FrameEvent } from "@mokly/frame";
import type { EntryDetailV4 } from "@mokly/model";

import type { MoklyViewerProps, ViewerHostTab } from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { rawIndexFixture } from "./catalogue_v10_fixture.js";
import { flush } from "./data_fakes.js";
import { richDetails } from "./reader_unknown_fixtures.js";
import { ORIGIN } from "./refresh_publication_fixtures.js";
import { registerShellDocument } from "./refresh_shell_fixture.js";

export const HOME = "product/browse/home";

/** The instance of the home screen's ready usage. */
export const ACTION_KEY = "a1".repeat(32);

/** The host's Agent tab, whose content links to another catalogue entry. */
export const agentTab: ViewerHostTab = {
  label: "Agent",
  icon: <svg data-agent-glyph="" />,
  content: (
    <p>
      Agent panel <a href="/view/components/action/">Open Action</a>
    </p>
  ),
};

/** `Omit` for each member of a union, so each props variant keeps its shape. */
type OmitEach<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** The props that a test gives, over the fixture's sources. */
export type HostProps = OmitEach<
  MoklyViewerProps,
  "baseUrl" | "detail" | "frameAdapter" | "index"
>;

/** An adapter that records how each mounted frame receives its events. */
function recordingAdapter() {
  const receivers: ((event: FrameEvent) => void)[] = [];
  const adapter: FrameAdapter = {
    async mount(_frame, view) {
      if (view.onEvent) receivers.push(view.onEvent);
      return {
        dispose: () => undefined,
        highlight: async () => undefined,
        listInstanceBoundaries: async () => [],
        scrollTo: async () => undefined,
        subscribe: () => () => undefined,
      };
    },
  };
  return { adapter, receivers };
}

/** Render the viewer on the home screen and wait for its frames. */
export async function renderHostedViewer(t: TestContext, props: HostProps) {
  registerShellDocument(t, "/");
  const details = new Map<string, EntryDetailV4>(
    richDetails().map((detail) => [detail.entry.path, detail]),
  );
  let { adapter, receivers } = recordingAdapter();
  const index = rawIndexFixture();
  // One detail source for the viewer's life, as a host memoizes it: a new
  // source starts a new viewer.
  const detail = (path: string) => {
    const found = details.get(path);
    if (!found) throw new Error(`No detail for ${path}`);
    return found;
  };
  const node = (next: HostProps) => (
    <MoklyViewer
      baseUrl={ORIGIN}
      detail={detail}
      frameAdapter={adapter}
      index={index}
      {...next}
    />
  );
  const view = render(node(props));
  await act(flush);
  await act(flush);
  return {
    container: view.container,
    /** Send a click on the home screen's instance from the first frame. */
    clickInstance: async () => {
      const receive = receivers[0];
      if (!receive) throw new Error("No frame mounted");
      await act(async () => {
        receive({ type: "click", key: ACTION_KEY, boxes: [] });
        await flush();
      });
    },
    /** Pass new props to the same viewer, which must stay mounted. */
    rerender: async (next: HostProps) => {
      const strip = () =>
        within(view.container).getByRole("tablist", { name: "Panel" });
      const before = strip();
      view.rerender(node(next));
      await act(flush);
      if (strip() !== before) throw new Error("The viewer mounted again");
    },
    /**
     * Pass new props, which may replace the viewer's loaded contents, and
     * with `newAdapter` a new frame adapter, which always replaces them.
     */
    replace: async (next: HostProps, newAdapter = false) => {
      if (newAdapter) ({ adapter, receivers } = recordingAdapter());
      view.rerender(node(next));
      await act(flush);
      await act(flush);
    },
  };
}

/** The labels of the strip's tabs, the selected one, and the shown body. */
export function panel(container: HTMLElement) {
  const strip = within(container).getByRole("tablist", { name: "Panel" });
  const tabs = within(strip).getAllByRole("tab");
  const shown = [...container.querySelectorAll('[role="tabpanel"]')].filter(
    (body) => !body.hasAttribute("hidden"),
  );
  return {
    selected: tabs
      .filter((tab) => tab.getAttribute("aria-selected") === "true")
      .map((tab) => tab.textContent),
    shown: shown.map((body) => body.getAttribute("aria-labelledby")),
    tabs: tabs.map((tab) => tab.textContent),
  };
}

/** The tab whose label is `label`. */
export function tab(container: HTMLElement, label: string): HTMLElement {
  return within(container).getByRole("tab", { name: label });
}

/** The labels of the dock's controls, in order. */
export function dock(container: HTMLElement): (string | null)[] {
  const group = within(container).getByRole("group", {
    name: "Canvas controls",
  });
  return within(group)
    .getAllByRole("button")
    .map((button) => button.textContent || button.getAttribute("aria-label"));
}
