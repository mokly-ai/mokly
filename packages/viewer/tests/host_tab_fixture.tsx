/**
 * An embedded `MoklyViewer` on the fixture home screen in a happy-dom
 * document, for the host tab tests. Its frames mount through a recording
 * adapter, and the home screen's details hold ready usage, so a click in a
 * frame selects the usage's instance. The host's tabs are the Agent tab and
 * the Review tab.
 */

import type { TestContext } from "node:test";

import { act, fireEvent, render, within } from "@testing-library/react";

import type { FrameAdapter, FrameEvent, FrameMount } from "@mokly/frame";
import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import type { MoklyViewerProps, ViewerHostTab } from "../src/host/types.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { RICH_INSTANCE, richDetails } from "./reader_unknown_fixtures.js";
import { ORIGIN } from "./refresh_publication_fixtures.js";
import { registerShellDocument } from "./refresh_shell_fixture.js";

export const HOME = "product/browse/home";

/** The instance of the home screen's ready usage. */
export const ACTION_KEY = RICH_INSTANCE;

/** The host's Agent tab, whose content links to another catalogue entry. */
export const agentTab: ViewerHostTab = {
  id: "agent",
  label: "Agent",
  icon: <svg data-agent-glyph="" />,
  content: (
    <p>
      Agent panel <a href="/view/components/action/">Open Action</a>
    </p>
  ),
};

/** A second host tab, which the host lists after the Agent tab. */
export const reviewTab: ViewerHostTab = {
  id: "review",
  label: "Review",
  icon: <svg data-review-glyph="" />,
  content: <p>Review panel</p>,
};

/** Omit keys from each member of a union, so that the union stays whole. */
type OmitEach<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/**
 * The props that a test gives, over the fixture's sources. `Omit` on the
 * props union alone would merge its selection members into one type.
 */
export type HostProps = OmitEach<
  MoklyViewerProps,
  "baseUrl" | "detail" | "frameAdapter" | "index" | "live"
> & {
  /** The detail reader in place of the detail fixtures. */
  detail?: (path: string) => EntryDetailV6;
  /** The catalogue in place of the index fixture. */
  index?: CatalogueReadModel;
};

/**
 * A mounted frame, how often the shell read the boxes of its instances, and
 * the highlight that the shell last gave it.
 */
interface RecordedMount {
  boundaryReads: number;
  frame: HTMLIFrameElement;
  highlight?: { keys: readonly string[]; mode: string };
  view: FrameMount;
}

/** An adapter that records each mounted frame and how it receives its events. */
function recordingAdapter() {
  const receivers: ((event: FrameEvent) => void)[] = [];
  const mounts: RecordedMount[] = [];
  const adapter: FrameAdapter = {
    async mount(frame, view) {
      const mount: RecordedMount = { boundaryReads: 0, frame, view };
      mounts.push(mount);
      if (view.onEvent) receivers.push(view.onEvent);
      return {
        dispose: () => undefined,
        highlight: async (keys, mode) => {
          mount.highlight = { keys: [...keys], mode };
        },
        listInstanceBoundaries: async () => {
          mount.boundaryReads += 1;
          return [];
        },
        scrollTo: async () => undefined,
        subscribe: () => () => undefined,
        updateUsage: async () => undefined,
      };
    },
  };
  return { adapter, mounts, receivers };
}

/**
 * Render the viewer on the home screen and wait for its frames. A `layout`
 * makes the window's media queries say that the shell draws that layout.
 */
export async function renderHostedViewer(
  t: TestContext,
  props: HostProps,
  layout?: "compact" | "full",
  prepareDocument?: () => void,
) {
  registerShellDocument(t, "/");
  prepareDocument?.();
  if (layout !== undefined)
    t.mock.method(window, "matchMedia", (query: string) => ({
      matches: query === NARROW_SHELL && layout === "compact",
      addEventListener() {},
      removeEventListener() {},
    }));
  const details = new Map<string, EntryDetailV6>(
    richDetails().map((detail) => [detail.path, detail]),
  );
  const { adapter, mounts, receivers } = recordingAdapter();
  const index = rawIndexFixture();
  // One detail source for every render, so that a rerender keeps the shell.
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
    /** The mounted frames, in the order of their mounts. */
    mounts,
    /** Send a click on the home screen's instance from the first frame. */
    clickInstance: async () => {
      const receive = receivers[0];
      if (!receive) throw new Error("No frame mounted");
      await act(async () => {
        receive({ type: "click", key: ACTION_KEY, boxes: [] });
        await flush();
      });
    },
    rerender: async (next: HostProps) => {
      view.rerender(node(next));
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

/**
 * The right panel's width that the viewer's root gives the stylesheets, and
 * the number of the panel's separators. Without a layout the bounds leave no
 * range, so the separator draws only its grip.
 */
export function panelResize(container: HTMLElement): {
  separators: number;
  width: string;
} {
  const root = container.querySelector<HTMLElement>("[data-mokly-shell]");
  if (!root) throw new Error("No viewer root");
  return {
    separators: container.querySelectorAll("[data-mokly-panel-resize]").length,
    width: root.style.getPropertyValue("--mbk-resized-panel-width"),
  };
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

/** The height of a sheet: closed, compact or expanded. */
export function sheet(
  container: HTMLElement,
  side: "left" | "right" = "right",
) {
  const element = container.querySelector(`[data-floating-panel="${side}"]`);
  if (!element) throw new Error(`No ${side} panel`);
  if (!element.hasAttribute("data-sheet-open")) return "closed";
  return element.hasAttribute("data-sheet-expanded") ? "expanded" : "compact";
}

/** Press the dock's control whose text or name is `label`. */
export async function pressDock(container: HTMLElement, label: string) {
  const group = within(container).getByRole("group", {
    name: "Canvas controls",
  });
  const control = within(group)
    .getAllByRole("button")
    .find(
      (button) =>
        button.textContent === label ||
        button.getAttribute("aria-label") === label,
    );
  if (!control) throw new Error(`No dock control ${label}`);
  await act(async () => {
    fireEvent.click(control);
  });
}

/** Press a control of the panel, such as a tab or the sheet's grabber. */
export async function press(control: HTMLElement) {
  await act(async () => {
    fireEvent.click(control);
  });
}

/** The panel sheet's grabber, by the name that says what a press does. */
export function grabber(container: HTMLElement, name: string): HTMLElement {
  return within(container).getByRole("button", { name });
}
