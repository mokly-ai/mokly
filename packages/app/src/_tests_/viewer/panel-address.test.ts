import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";

import { readQuery } from "../../navigation/query";
import { usePanelAddress } from "../../screens/viewer/panel-address";
import { readViewerState } from "../../viewer/selection";

declare const happyDOM: DetachedWindowAPI;

const defaults = { scheme: "light", publication: true } as const;

/** The query left after the reader leaves a snapshot at `search`. */
function leftFrom(search: string): string {
  const pathname = "/acme/web/branches";
  happyDOM.setURL("https://app.example" + pathname + search);
  const { state } = readViewerState(readQuery(search), defaults);
  const { result, unmount } = renderHook(() =>
    usePanelAddress({
      pathname,
      search,
      defaults,
      state,
      panel: state.panel,
      closeMenus: () => undefined,
    }),
  );
  act(() => result.current.leaveSnapshot());
  unmount();
  return window.location.search;
}

test("leaving a publication for a newer one drops only the snapshot from the address", () => {
  const kept = "?branch=topic&view=changes&catalogueScreen=notice%2Fdraft";
  const snapshot = `&catalogueSnapshot=${"a".repeat(64)}`;
  assert.equal(leftFrom(kept + snapshot), kept);
  assert.equal(leftFrom(kept), kept);
});
