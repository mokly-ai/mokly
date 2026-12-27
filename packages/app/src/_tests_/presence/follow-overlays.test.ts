import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { useAddress } from "../../navigation/address";
import { readQuery } from "../../navigation/query";
import { viewerPage } from "../../navigation/viewer-path";
import { usePresencePage } from "../../presence/use-presence";
import { usePanelAddress } from "../../screens/viewer/panel-address";
import { useThreadAddress } from "../../viewer/comments/address";
import { readViewerState } from "../../viewer/selection";

import { commit, place, presenceFixture, tab } from "./fixture";

/*
 * Steps through the history of a page whose panels and threads have entries of
 * their own. Follow writes each move on the same commit into the entry on top.
 */

const home = "specs/home";
const pricing = "specs/pricing";
const thread = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";
const main = "/acme/web/branches/main";
const defaults = { scheme: "light", account: true, publication: true } as const;
const states = ["loading", "pending", "ready"] as const;
type State = (typeof states)[number];

let pages = 0;

/** A page at Home whose reader follows Maya, who reads Home too. */
function followingPage(t: TestContext, state: State, keys = "") {
  const live = presenceFixture();
  live.detach();
  const id = "page-" + String((pages += 1));
  window.history.pushState(
    { id },
    "",
    `${main}/~/${home}?commit=${commit}${keys}`,
  );
  const hook = renderHook(
    (props: { state: State }) => {
      const { pathname, search } = useAddress();
      const query = readQuery(viewerPage(pathname, search).query);
      const { selection, panel } = readViewerState(query, defaults).state;
      const closeMenus = () => undefined;
      const panels = usePanelAddress({
        ...{ pathname, search, defaults, panel, closeMenus },
        state: { selection, panel },
      });
      const threads = useThreadAddress(pathname);
      const { screen = null, viewport, scheme } = selection;
      const at = place(screen, commit, { viewport, colorScheme: scheme });
      usePresencePage(
        live.presence,
        props.state === "loading"
          ? undefined
          : { kind: props.state, place: at },
        ({ screenPath }, navigation) =>
          panels.go(
            {
              selection: { ...selection, screen: screenPath ?? undefined },
              panel,
            },
            false,
            navigation,
          ),
      );
      return { panels, threads };
    },
    { initialProps: { state } },
  );
  t.after(() => hook.unmount());
  const maya = tab("maya-1", "maya", { location: place(home) });
  act(() => live.open(maya));
  act(() => live.presence.startFollowing("maya"));
  const stepped = (step: () => void) =>
    act(async () => {
      const landed = new Promise((land) =>
        window.addEventListener("popstate", land, {
          once: true,
          capture: true,
        }),
      );
      step();
      await landed;
    });
  return {
    share: () => act(() => hook.result.current.panels.openPanel("share")),
    closeShare: () => stepped(() => hook.result.current.panels.closePanel()),
    thread: () => act(() => hook.result.current.threads.open(thread)),
    closeThread: () => stepped(() => hook.result.current.threads.toList()),
    back: () => stepped(() => window.history.back()),
    forward: () => stepped(() => window.history.forward()),
    moves: (...screens: string[]) => {
      for (const screen of screens)
        act(() =>
          live.hear({
            type: "location",
            connection: "maya-1",
            location: place(screen),
          }),
        );
    },
    is: (next: State) => act(() => hook.rerender({ state: next })),
    screen: () => window.location.pathname.split("/~/")[1],
    follows: () => live.presence.bar().following?.id === "maya",
  };
}

for (const state of states)
  for (const overlay of ["share", "thread"] as const) {
    const close = overlay === "share" ? "closeShare" : "closeThread";
    test(`${overlay} that closes at the place where it opened keeps Follow while the page is ${state}, and so does Forward to it`, async (t) => {
      const page = followingPage(t, state);
      page[overlay]();
      page.moves(pricing, home);
      await page[close]();
      assert.equal(window.location.search, "?commit=" + commit);
      await page.forward();
      await page.back();
      page.is("ready");
      assert.equal(page.follows(), true);

      await page.forward();
      assert.equal(page.follows(), true);
      page.moves(pricing);
      assert.equal(page.screen(), pricing);
      assert.equal(page.follows(), true);
    });

    test(`Back that closes ${overlay} and shows another place stops Follow while the page is ${state}`, async (t) => {
      const page = followingPage(t, state);
      page[overlay]();
      page.moves(pricing);
      await page[close]();
      assert.equal(page.screen(), home);
      page.is("ready");
      assert.equal(page.follows(), false);
      page.moves("specs/team");
      assert.equal(page.screen(), home);
    });

    test(`Forward to ${overlay} at an earlier place stops Follow while the page is ${state}`, async (t) => {
      const page = followingPage(t, state);
      page[overlay]();
      page.moves(pricing, home);
      await page[close]();
      page.moves(pricing);
      await page.forward();
      assert.equal(page.screen(), home);
      page.is("ready");
      assert.equal(page.follows(), false);
    });
  }

test("Back through a panel over a thread keeps Follow at the same place and stops it at another one", async (t) => {
  for (const [last, follows] of [
    [home, true],
    [pricing, false],
  ] as const) {
    const page = followingPage(t, "pending");
    page.thread();
    page.share();
    page.moves(pricing, last);
    await page.back();
    await page.back();
    page.is("ready");
    assert.equal(page.screen(), home);
    assert.equal(page.follows(), follows);
  }
});

test("an address that names the defaults shows the same place as one without them", async (t) => {
  const page = followingPage(t, "pending", "&scheme=light&viewport=both");
  page.share();
  page.moves(pricing, home);
  await page.closeShare();
  page.is("ready");
  assert.equal(page.follows(), true);
});

test("Back to another viewport or scheme of the same screen stops Follow", async (t) => {
  for (const keys of ["&scheme=dark", "&viewport=mobile"]) {
    const page = followingPage(t, "pending", keys);
    page.share();
    await page.closeShare();
    page.is("ready");
    assert.equal(page.follows(), false, keys);
  }
});
