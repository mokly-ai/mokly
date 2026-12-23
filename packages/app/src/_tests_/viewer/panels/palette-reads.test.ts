import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";
import type { ReactNode } from "react";

import { api } from "../../../api/client";
import type { Branch } from "../../../api/types";
import { appOrigin } from "../../../config";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { SessionProvider } from "../../../session/context";
import type { PaletteInput } from "../../../viewer/panels/command-palette";
import type { PaletteTab } from "../../../viewer/panels/palette-tabs";
import { apiFailure } from "../../api-responses";
import { branchRow } from "../build-fixtures";
import { publication } from "../fixtures";

import { actionInput, index } from "./palette-fixtures";

/**
 * The command palette's own reads, mounted in a DOM: All lists the history
 * that the palette reads for it, and the palette's Copy link copies the link
 * that Share shows and closes the palette, and a palette that opens again
 * lists the last answer while it reads again. The API client's middleware
 * answers the history and the references, and the clipboard records each
 * write.
 */

/** The address that Share's link names. */
const target = "/acme/catalogue/branches?branch=main&commit=abc123";

/** A JSON answer of the API. */
function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

/** The API is busy. */
function busy(): Response {
  const { status, body } = apiFailure("unavailable");
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** The project's branches, or a failed read of them. */
let branches: () => Promise<Branch[] | undefined> = async () => [];

/** The API answers these reads, and is busy for every other one. */
const answering: Middleware = {
  async onRequest({ schemaPath }) {
    if (schemaPath.endsWith("/history"))
      return json({
        items: [{ kind: "publication", publication: publication() }],
        nextCursor: null,
      });
    if (schemaPath.endsWith("/branches")) {
      const items = await branches();
      return items ? json({ items, nextCursor: null }) : busy();
    }
    if (schemaPath.endsWith("/pull-requests"))
      return json({ items: [], nextCursor: null });
    return busy();
  },
};

/** The text of each clipboard write. */
const written: string[] = [];
before(() => {
  api.use(answering);
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        written.push(text);
      },
    },
  });
});
after(() => api.eject(answering));

/** The palette's input on `tab`, with Share offered for one publication. */
function input(
  tab: PaletteTab,
  onClose: () => void,
  currentId = "p1",
): PaletteInput {
  const nothing = () => undefined;
  return {
    tab,
    tabHref: (to) => "/acme/catalogue/main?panel=" + to,
    onTab: nothing,
    onClose,
    projectId: "project",
    place: {
      workspaceSlug: "acme",
      projectSlug: "catalogue",
      onFollow: nothing,
    },
    history: {
      currentId,
      refLabel: "main",
      publicationRef: { kind: "branch", name: "main" },
    },
    screens: { status: "ready", index },
    selected: undefined,
    onSelectScreen: nothing,
    actions: actionInput(),
    share: {
      projectId: "project",
      publicationId: "p1",
      target,
      live: false,
      visibility: "private",
      selection: {
        view: "all",
        viewport: "both",
        scheme: "light",
        search: "",
        tags: [],
      },
      defaults: { scheme: "light" },
      comparable: false,
    },
  };
}

/** The providers of the viewer screen, with nobody signed in. */
function provided(children: ReactNode) {
  return createElement(SharedUiThemeProvider, {
    theme: paletteUiTheme("light"),
    children: createElement(ConfigurationProvider, {
      children: createElement(SessionProvider, {
        children: createElement(ToastProvider, { children }),
      }),
    }),
  });
}

/** The palette alone. */
async function palette(
  tab: PaletteTab,
  onClose: () => void = () => undefined,
  currentId?: string,
) {
  const { CommandPalette } =
    await import("../../../viewer/panels/command-palette");
  return createElement(CommandPalette, {
    input: input(tab, onClose, currentId),
  });
}

/** The palette in its providers. */
async function drawn(tab: PaletteTab, onClose?: () => void) {
  return provided(await palette(tab, onClose));
}

test("All's search lists the history that the palette reads for it", async () => {
  const view = render(await drawn("search"));
  try {
    // Only the history row holds the publication's short SHA.
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "76d15b6" },
    });
    await waitFor(() => screen.getByRole("group", { name: "History" }));
  } finally {
    view.unmount();
  }
});

/**
 * The project's layout route, whose page draws the palette open on a tab, or
 * no palette.
 */
async function projectPages() {
  const { default: ProjectLayout } =
    await import("../../../../app/[workspace]/[project]/_layout");
  const { routed } = await import("../../press-doubles");
  const tabs = {
    switcher: await palette("switcher"),
    history: await palette("history"),
    historyOfNext: await palette("history", undefined, "p2"),
  };
  return (open?: keyof typeof tabs) => {
    routed.page = open ? tabs[open] : null;
    return provided(createElement(ProjectLayout));
  };
}

test("a palette that opens again lists the last branches while it reads again", async () => {
  const page = await projectPages();
  const waiting = () => screen.queryAllByText(/Loading branches/).length > 0;
  branches = async () => [branchRow("main")];
  const view = render(page());
  try {
    view.rerender(page("switcher"));
    assert.ok(waiting(), "the first read waits");
    await waitFor(() => screen.getByRole("option", { name: /main/ }));

    // The rows show before the held read answers, and its answer joins them.
    let answer: ((items: Branch[]) => void) | undefined;
    branches = () => new Promise((resolve) => (answer = resolve));
    view.rerender(page());
    assert.equal(screen.queryAllByRole("option").length, 0);
    view.rerender(page("switcher"));
    screen.getByRole("option", { name: /main/ });
    assert.equal(waiting(), false);
    await waitFor(() => assert.ok(answer, "the palette reads again"));
    screen.getByRole("option", { name: /main/ });
    answer?.([branchRow("main"), branchRow("topic")]);
    await waitFor(() => screen.getByRole("option", { name: /topic/ }));

    // A failed read forgets the answer, so the next palette waits.
    branches = async () => undefined;
    view.rerender(page());
    view.rerender(page("switcher"));
    await waitFor(() => screen.getByText("Branches couldn’t load"));
    view.rerender(page());
    view.rerender(page("switcher"));
    assert.ok(waiting(), "no answer is kept after a failure");
  } finally {
    view.unmount();
    branches = async () => [];
  }
});

test("a palette that opens again on another entry lists the last history while it reads again", async () => {
  const page = await projectPages();
  const waiting = () => screen.queryAllByText(/Loading history/).length > 0;
  const view = render(page());
  try {
    view.rerender(page("history"));
    assert.ok(waiting(), "the first read waits");
    await waitFor(() => screen.getByRole("option", { name: /76d15b6/ }));
    view.rerender(page());
    assert.equal(screen.queryAllByRole("option").length, 0);
    view.rerender(page("historyOfNext"));
    screen.getByRole("option", { name: /76d15b6/ });
    assert.equal(waiting(), false);
  } finally {
    view.unmount();
  }
});

test("the palette's Copy link copies Share's link and closes the palette", async () => {
  written.length = 0;
  let closed = 0;
  const view = render(await drawn("actions", () => (closed += 1)));
  try {
    const row = () => screen.getByText("Copy link");
    // The link is composed as the palette opens. Wait until a press copies it.
    await waitFor(async () => {
      written.length = 0;
      closed = 0;
      fireEvent.click(row());
      await new Promise((settle) => setImmediate(settle));
      assert.deepEqual(written, [new URL(target, appOrigin).href]);
    });
    assert.equal(closed, 1);
  } finally {
    view.unmount();
  }
});

test("after a version failure, Screens names its own failure and offers Reload", async () => {
  const { ScreensState } =
    await import("../../../viewer/panels/palette-screens");
  // The package Button resolves to the press double, which records each
  // button that a render draws.
  const { forget, seen } = await import("../../press-doubles");
  forget();
  let reloads = 0;
  const view = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ScreensState, {
        screens: { status: "version", reload: () => (reloads += 1) },
      }),
    }),
  );
  try {
    // The version headline is the stage card's own, which keeps the
    // diagnostic in its Details. The tab names its own failure.
    screen.getByText("Screens couldn’t load");
    assert.equal(screen.queryByText(/compatible viewer/), null);
    const reload = seen.buttons.find((button) => button.label === "Reload");
    assert.ok(reload, "Reload is drawn");
    reload.onPress?.();
    assert.equal(reloads, 1);
  } finally {
    view.unmount();
  }
});
