import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";

import { readQuery } from "../../navigation/query";
import { viewerPage } from "../../navigation/viewer-path";
import { usePanelAddress } from "../../screens/viewer/panel-address";
import { readViewerState } from "../../viewer/selection";

declare const happyDOM: DetachedWindowAPI;

const defaults = { scheme: "light", publication: true } as const;

const pathname = "/acme/web/branches/topic/screens/notice/draft";

/** The address left after the reader leaves a snapshot at `search`. */
function leftFrom(search: string): string {
  happyDOM.setURL("https://app.example" + pathname + search);
  const { state } = readViewerState(
    readQuery(viewerPage(pathname, search).query),
    defaults,
  );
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
  return window.location.pathname + window.location.search;
}

test("leaving a publication for a newer one drops only the snapshot from the address", () => {
  const kept = "?view=changes&viewport=mobile";
  const snapshot = `&catalogueSnapshot=${"a".repeat(64)}`;
  assert.equal(leftFrom(kept + snapshot), pathname + kept);
  assert.equal(leftFrom(kept), pathname + kept);
});
