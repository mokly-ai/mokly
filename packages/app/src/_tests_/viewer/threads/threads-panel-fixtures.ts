import "../../dom";

import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";

import type { Project } from "../../../api/types";
import type { ThreadChange } from "../../../data/threads";
import type {
  ProjectThreads,
  ThreadControl,
} from "../../../viewer/threads/scope";
import type { NewThreadPlace } from "../../../viewer/threads/threads-panel";
import { thread } from "../../data/thread-fixtures";
import { building } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

/*
 * The Threads panel in a DOM, over two threads, for its tests.
 */
registerViewerModules();
// A pointer viewport, which React Native for Web reads from the document.
for (const [side, size] of [
  ["clientWidth", 1280],
  ["clientHeight", 900],
] as const)
  Object.defineProperty(document.documentElement, side, { value: size });
window.dispatchEvent(new Event("resize"));

export const base = "/workspace/private-project";
const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
export const cards = thread({ activityAt: ago(5) });
export const footer = thread({
  id: "thread-2",
  shortId: "b2c3d4e5",
  title: "Rework the footer",
  branch: "alex/footer",
  createdById: "alex",
  createdByName: "Alex",
  activityAt: ago(120),
  working: true,
});

interface Case {
  state?: ProjectThreads["state"];
  failures?: ProjectThreads["failures"];
  project?: Project;
  branch?: string;
  newThread?: NewThreadPlace;
  source?: "package" | "fallback";
}

/** Draw the panel, and record what its rows open and change. */
export async function drawn(t: TestContext, shown: Case = {}) {
  const { ThreadsPanel } =
    await import("../../../viewer/threads/threads-panel");
  const { ViewerSlotSourceBoundary } =
    await import("../../../viewer/slot-source");
  const opened: [string, string][] = [];
  const changes: [string, ThreadChange][] = [];
  let retries = 0;
  function Panel() {
    const [control, setControl] = useState<ThreadControl>();
    return createElement(ThreadsPanel, {
      input: {
        project: shown.project ?? building,
        threads: {
          state: shown.state ?? { status: "ready", value: [cards, footer] },
          listReads: 1,
          failures: shown.failures ?? new Map(),
          refresh: () => (retries += 1),
          put: () => undefined,
          change: (id, change) => changes.push([id, change]),
          control,
          setControl,
        },
        onOpen: (href, branch) => opened.push([href, branch]),
        defaultBranch: "main",
        branch: shown.branch,
        newThread: shown.newThread ?? { kind: "hidden" },
      },
    });
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ViewerSlotSourceBoundary, {
        source: shown.source ?? "fallback",
        children: createElement(Panel),
      }),
    }),
  );
  await act(async () => undefined);
  t.after(() => localStorage.clear());
  const links = () => screen.getAllByRole("link");
  return {
    opened,
    changes,
    retries: () => retries,
    links,
    current: () =>
      links()
        .filter((link) => link.getAttribute("aria-current") === "page")
        .map((link) => link.getAttribute("href")),
    async menu(title: string) {
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", { name: `More for ${title}` }),
        ),
      );
    },
    async choose(label: string) {
      const row = await screen.findByRole("menuitem", { name: label });
      await act(async () => fireEvent.click(row));
    },
    field: () => screen.queryByRole("textbox", { name: "Thread title" }),
  };
}
