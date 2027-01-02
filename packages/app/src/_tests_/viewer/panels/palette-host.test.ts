import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { ApiError } from "../../../api/errors";
import type { Session } from "../../../api/types";
import type { ViewerAddressState } from "../../../screens/viewer/address-state";
import type { ViewerCatalogue } from "../../../screens/viewer/viewer-catalogue";
import type { AccessState } from "../../../viewer/access";
import type { ViewerSelection } from "../../../viewer/host";
import { openingOpener } from "../../../viewer/panels/palette-tabs";
import { readViewerState } from "../../../viewer/selection";
import type { PanelId } from "../../../viewer/selection";
import { session } from "../../session/fixture";
import { publication } from "../fixtures";

import { index } from "./palette-fixtures";

/**
 * The viewer screen's side of the command palette: what its Screens tab lists
 * for each state of the catalogue, which control a tab change leaves to take
 * the focus back, and how a screen choice writes the address.
 */

const retry = () => undefined;
const reload = () => undefined;

/** A ready publication's catalogue, with its access and its index read. */
function opened(
  access: AccessState,
  status: ViewerCatalogue["state"]["read"]["status"] = "ready",
  failed = false,
): ViewerCatalogue {
  return {
    access: { state: access, retry },
    state: failed
      ? { read: { status }, failure: { details: "index v99" } }
      : { read: { status } },
    publication: publication(),
  };
}

const refusal = new ApiError({
  code: "unavailable",
  reason: "unavailable",
  message: "The API is busy.",
  requestId: "req_palette_host",
  status: 503,
});

test("Screens follows the stage's state of the catalogue", async () => {
  const { paletteScreens } =
    await import("../../../screens/viewer/palette-host");
  const { useStageSource } =
    await import("../../../screens/viewer/stage-source");
  const open: AccessState = { status: "open" };
  const scope = {
    entry: { kind: "publication", publication: publication() },
    publicationRef: undefined,
  } as const;
  const { result } = renderHook(() => useStageSource("palette", scope));
  act(() => {
    result.current.onSourceChange({
      kind: "installed",
      snapshot: {
        index,
        tag: result.current.tag,
        source: {},
        readDetail: async () => undefined,
      },
    });
  });
  const hosted = {
    ...opened(open),
    source: result.current,
  };
  assert.deepEqual(paletteScreens(hosted, reload), { status: "ready", index });
  assert.deepEqual(paletteScreens(opened(open), reload), {
    status: "waiting",
  });
  assert.deepEqual(paletteScreens(opened({ status: "granting" }), reload), {
    status: "waiting",
  });
  // A refused exchange and a failed read both offer Try again, which repeats
  // the exchange and then the read.
  for (const catalogue of [
    opened({ status: "refused", error: refusal }),
    opened(open, "failed"),
  ])
    assert.deepEqual(paletteScreens(catalogue, reload), {
      status: "failed",
      retry,
    });
  assert.deepEqual(paletteScreens(opened({ status: "blocked" }), reload), {
    status: "blocked",
    catalogueUrl: "https://p-p1.catalogues.example",
  });
  assert.deepEqual(paletteScreens(opened(open, "ready", true), reload), {
    status: "version",
    reload,
  });
  // A live request can have no installed index yet.
  const live = { ...opened(open), liveOrigin: "http://localhost:4000" };
  assert.deepEqual(paletteScreens(live, reload), {
    status: "none",
    live: true,
  });
  const liveIndex = { ...index, revision: index.revision + 1, screens: [] };
  act(() => {
    result.current.onSourceChange({
      kind: "installed",
      snapshot: {
        index: liveIndex,
        tag: result.current.tag,
        source: {},
        readDetail: async () => undefined,
      },
    });
  });
  assert.deepEqual(
    paletteScreens({ ...live, source: result.current }, reload),
    {
      status: "ready",
      index: liveIndex,
    },
  );
  const validating = {
    ...opened(open),
    publication: publication({ state: "validating" }),
  };
  assert.deepEqual(paletteScreens(validating, reload), {
    status: "none",
    live: false,
  });
});

test("a change of the palette's tab keeps the control that opened the palette", () => {
  const cases: [PanelId | undefined, PanelId, string | undefined][] = [
    [undefined, "threads", "threads"],
    [undefined, "history", "history"],
    [undefined, "search", undefined],
    ["threads", "history", undefined],
    ["history", "threads", undefined],
    ["search", "threads", undefined],
    ["threads", "share", "share"],
    ["share", "threads", "threads"],
    ["search", "feedback", undefined],
  ];
  for (const [open, next, opener] of cases)
    assert.equal(openingOpener(open, next), opener, `${open} to ${next}`);
});

test("a screen choice replaces the palette's entry with the selection of that screen", async () => {
  const { usePaletteHost } =
    await import("../../../screens/viewer/palette-host");
  const defaults = { scheme: "light" as const };
  const { state } = readViewerState({ panel: "screens" }, defaults);
  const address: ViewerAddressState = {
    pathname: "/acme/catalogue/main",
    search: "?panel=screens",
    state,
    corrected: false,
    moved: false,
    defaults,
    panel: state.panel,
    settingsRequested: false,
    comparable: true,
  };
  const writes: [{ selection: ViewerSelection; panel?: PanelId }, boolean][] =
    [];
  const nothing = () => undefined;
  const { result } = renderHook(() =>
    usePaletteHost(
      address,
      "Catalogue",
      opened({ status: "open" }),
      { newThread: { kind: "hidden" }, shareable: true },
      {
        account: {
          onSettings: nothing,
          onSignOut: nothing,
          onSignIn: nothing,
          onLeave: nothing,
        },
        go: (next, push) => writes.push([next, push]),
        openPanel: nothing,
        closePanel: nothing,
      },
    ),
  );
  result.current.onSelectScreen("product/browse/start");
  assert.equal(writes.length, 1);
  const [next, push] = writes[0]!;
  assert.equal(push, false);
  assert.equal(next.panel, undefined);
  assert.equal(next.selection.screen, "product/browse/start");
});

test("the palette offers the projects, Settings and Sign out to a signed-in reader, and Sign in, which takes its entry, to anybody else", async () => {
  const { usePaletteHost } =
    await import("../../../screens/viewer/palette-host");
  const { forget, seen } = await import("../../press-doubles");
  const defaults = { scheme: "light" as const };
  const { state } = readViewerState(
    { panel: "actions", catalogueScreen: "home" },
    defaults,
  );
  const address: ViewerAddressState = {
    pathname: "/acme/catalogue",
    search: "?viewport=both&label=A%20B&panel=actions",
    state,
    corrected: false,
    moved: false,
    defaults,
    panel: state.panel,
    settingsRequested: false,
    comparable: true,
  };
  const done: string[] = [];
  const does = (name: string) => () => void done.push(name);
  const palette = (reader?: Session) =>
    renderHook(() =>
      usePaletteHost(
        address,
        "Catalogue",
        opened({ status: "open" }),
        { newThread: { kind: "hidden" }, shareable: true, session: reader },
        {
          account: {
            onSettings: does("settings"),
            onSignOut: does("sign out"),
            onSignIn: does("sign in"),
            onLeave: does("leave"),
          },
          go: does("go"),
          openPanel: does("open"),
          closePanel: does("close"),
        },
      ),
    ).result.current;
  const host = (reader?: Session) => palette(reader).actions;
  assert.equal(
    palette().tabHref("history"),
    "/acme/catalogue?viewport=both&label=A%20B&panel=history",
  );
  const signedIn = host(session(false));
  assert.equal(signedIn.signIn, undefined);
  assert.ok(signedIn.projects && signedIn.settings && signedIn.feedback);
  signedIn.signOut?.();
  assert.deepEqual(done, ["close", "sign out"]);

  const signedOut = host();
  assert.deepEqual(
    [
      signedOut.projects,
      signedOut.settings,
      signedOut.feedback,
      signedOut.signOut,
    ],
    [undefined, undefined, undefined, undefined],
  );
  forget();
  signedOut.signIn?.();
  assert.deepEqual(seen.replaced, [
    "/sign-in?returnTo=" +
      encodeURIComponent("/acme/catalogue?viewport=both&label=A%20B"),
  ]);
});
