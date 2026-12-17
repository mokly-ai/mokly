import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type {
  DesktopLocalBridge,
  HostState,
  LocalRepositories,
} from "../../../../../desktop/src/local-bridge";
import { desktopVerifierKey } from "../../../navigation/desktop-sign-in";
import { checkoutId, localBridge } from "../../local/local-fixture";
import { shellAuth } from "../../page-window";

import { localPage, mountLocal } from "./local-page";
import type { SessionAnswer } from "./local-page";

const other = "0123456789abcde0";
const docs = "0123456789abcde1";

/** Two repositories: one with two checkouts, the other with one. */
function snapshot(host: HostState): LocalRepositories {
  const checkout = (id: string, folder: string, branch: string | null) => ({
    id,
    folder,
    branch,
    origin: null,
    host,
  });
  return {
    homeFolder: "/reader",
    repositories: [
      {
        folder: "/reader/code/site",
        name: "site",
        configPath: "mokly.config.json",
        checkouts: [
          checkout(checkoutId, "/reader/code/site", "main"),
          checkout(other, "/reader/trees/site-fix", null),
        ],
      },
      {
        folder: "/reader/code/docs",
        name: "docs",
        configPath: "mokly.config.json",
        checkouts: [checkout(docs, "/reader/code/docs", "main")],
      },
    ],
  };
}

async function checkoutPage(
  t: TestContext,
  search = "",
  overrides: Partial<DesktopLocalBridge> = {},
  session: SessionAnswer = "signed-out",
) {
  localStorage.clear();
  t.after(() => localStorage.clear());
  const fixture = localBridge({
    repositories: async () => snapshot({ state: "starting" }),
    ...overrides,
  });
  const address = `/local/${checkoutId}${search}`;
  localPage(t, address, fixture.bridge, session);
  // The page's own entry, which Back returns to from an entry that it pushed.
  window.history.replaceState(null, "", address);
  const view = await mountLocal();
  return { view, emit: fixture.emit };
}

type View = Awaited<ReturnType<typeof checkoutPage>>["view"];

function pill(view: View) {
  return view.getByTestId("local-checkout").getAttribute("aria-label");
}

async function press(view: View, name: string) {
  await act(async () => fireEvent.click(view.getByRole("button", { name })));
}

test("the pill and the stage say the state of the checkout's host", async (t) => {
  const { view, emit } = await checkoutPage(t);
  assert.equal(pill(view), "main, Starting");
  assert.equal(
    view.getByText("Starting Mokly…").textContent,
    "Starting Mokly…",
  );

  await act(async () => emit(checkoutId, { state: "failed", message: "boom" }));
  assert.equal(pill(view), "main, Stopped");
  assert.equal(
    view.getByText("Mokly couldn’t start").textContent,
    "Mokly couldn’t start",
  );
  assert.equal(view.getByText("boom").textContent, "boom");

  await act(async () =>
    emit(checkoutId, { state: "cli-old", floor: "0.31.0", version: "0.30.0" }),
  );
  assert.equal(
    view.getByText(
      "This app needs @mokly/mokly 0.31.0 or later. This checkout has 0.30.0.",
    ).textContent,
    "This app needs @mokly/mokly 0.31.0 or later. This checkout has 0.30.0.",
  );

  await act(async () =>
    emit(checkoutId, { state: "cli-new", version: "0.34.0" }),
  );
  assert.equal(
    view.getByRole("button", { name: "Check for updates" }).textContent?.trim(),
    "Check for updates",
  );
});

test("Try again sends one retry and waits until the host answers", async (t) => {
  let answer: (state: HostState | null) => void = () => undefined;
  const retry = t.mock.fn(
    (_id: string) =>
      new Promise<HostState | null>((resolve) => {
        answer = resolve;
      }),
  );
  const { view, emit } = await checkoutPage(t, "", { retry });
  await act(async () => emit(checkoutId, { state: "failed", message: null }));
  // Testing Library wraps each press in `act`. The retry stays held, and an
  // async `act` would wait on the busy control's animation.
  const again = view.getByRole("button", { name: "Try again" });
  fireEvent.click(again);
  fireEvent.click(again);
  assert.deepEqual(
    retry.mock.calls.map(({ arguments: args }) => args),
    [[checkoutId]],
  );
  const control = () => view.getByTestId("local-host-retry");
  assert.equal(control().getAttribute("aria-busy"), "true");
  await act(async () => answer({ state: "starting" }));
  assert.equal(control().getAttribute("aria-busy"), null);
});

test("the switcher lists the checkouts, says Current, and opens another checkout", async (t) => {
  const { view } = await checkoutPage(t, "?panel=switcher");
  const rows = view.getAllByRole("option").map((row) => row.textContent);
  assert.deepEqual(rows, [
    "mainStarting · ~/code/siteCurrent",
    "site-fixStarting · ~/trees/site-fix",
  ]);
  assert.equal(
    view.getByText("Sign in to open this project’s published branches.")
      .textContent,
    "Sign in to open this project’s published branches.",
  );
  await act(async () => fireEvent.click(view.getAllByRole("option")[1]));
  assert.equal(window.location.pathname, "/local/" + other);
});

test("a plain Enter on the Current row closes the switcher, and Command or Control with Enter does nothing there", async (t) => {
  const { view } = await checkoutPage(t);
  // The pill opens the switcher in an entry of its own, which a close undoes.
  await act(async () => fireEvent.click(view.getByTestId("local-checkout")));
  const search = view.getByRole("combobox", {
    name: "Find a branch or checkout",
  });
  const list = () =>
    view.queryByRole("listbox", { name: "Branches and checkouts" });
  for (const held of [{ metaKey: true }, { ctrlKey: true }]) {
    await act(async () => fireEvent.keyDown(search, { key: "Enter", ...held }));
    const name = Object.keys(held)[0];
    assert.notEqual(list(), null, name);
    assert.equal(window.location.search, "?panel=switcher", name);
  }
  await act(async () => fireEvent.keyDown(search, { key: "Enter" }));
  assert.equal(list(), null);
  assert.equal(window.location.search, "");
});

test("Repositories opens another repository's checkout and offers Add repository", async (t) => {
  const { view } = await checkoutPage(t, "?panel=repositories");
  assert.equal(
    view.getByRole("button", { name: "Add repository" }).textContent?.trim(),
    "Add repository",
  );
  await act(async () => fireEvent.click(view.getByText("docs")));
  assert.equal(window.location.pathname, "/local/" + docs);
});

test("More holds the repository row, then Sign in or the account rows by the session", async (t) => {
  const expected: [SessionAnswer, string[]][] = [
    ["signed-out", ["site", "Sign in"]],
    ["signed-in", ["site", "Settings", "Docs", "Changelog", "Sign out"]],
    ["pending", ["site"]],
  ];
  for (const [session, rows] of expected)
    await t.test(session, async (each) => {
      const { view } = await checkoutPage(each, "", {}, session);
      await press(view, "More");
      assert.deepEqual(
        view.getAllByRole("menuitem").map((row) => row.textContent),
        rows,
      );
      view.unmount();
    });
});

test("More's repository row opens Repositories", async (t) => {
  const { view } = await checkoutPage(t);
  await press(view, "More");
  await act(async () =>
    fireEvent.click(view.getByRole("menuitem", { name: "site" })),
  );
  assert.equal(window.location.search, "?panel=repositories");
  assert.equal(
    view.getByRole("button", { name: "Add repository" }).textContent?.trim(),
    "Add repository",
  );
});

test("Sign in at a second checkout keeps the window's verifier and returns to that checkout", async (t) => {
  // The flow that Sign in at the other checkout started, whose page closed.
  const verifier = "a".repeat(64);
  sessionStorage.setItem(
    desktopVerifierKey,
    JSON.stringify({ verifier, returnTo: "/local/" + other }),
  );
  t.after(() => sessionStorage.removeItem(desktopVerifierKey));
  window.moklyDesktopAuth = shellAuth();
  t.after(() => delete window.moklyDesktopAuth);
  const opened = new Promise<string>((resolve) => {
    t.mock.method(window, "open", (address: string) => {
      resolve(address);
      return null;
    });
  });
  const { view } = await checkoutPage(t);
  await press(view, "More");
  await act(async () =>
    fireEvent.click(view.getByRole("menuitem", { name: "Sign in" })),
  );
  const approval = new URL(await opened, window.location.href);
  assert.deepEqual(
    JSON.parse(sessionStorage.getItem(desktopVerifierKey) ?? "null"),
    { verifier, returnTo: "/local/" + checkoutId },
  );
  // The challenge of the same verifier, as the API's own tests exchange it.
  assert.equal(
    approval.searchParams.get("code_challenge"),
    "_-BU_nrgy23GXDr5th1SCfQ5hR20PQulmXM33xVGaOs",
  );
});
