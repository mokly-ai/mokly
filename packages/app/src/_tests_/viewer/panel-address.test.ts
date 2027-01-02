import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";

import { useAddress } from "../../navigation/address";
import { readQuery } from "../../navigation/query";
import { viewerPage } from "../../navigation/viewer-path";
import { usePanelAddress } from "../../screens/viewer/panel-address";
import { readViewerState } from "../../viewer/selection";

declare const happyDOM: DetachedWindowAPI;

const defaults = { scheme: "light", publication: true } as const;

const pathname = "/acme/web/branches/topic/~/notice/draft";

/** The address that one write of the viewer leaves, from the page at `search`. */
function written(
  search: string,
  write: (address: ReturnType<typeof usePanelAddress>) => void,
): string {
  happyDOM.setURL("https://app.example" + pathname + search);
  const { state } = readViewerState(
    readQuery(viewerPage(pathname, search).query),
    defaults,
  );
  const { result, unmount } = renderHook(() => {
    useAddress();
    return usePanelAddress({
      pathname,
      search,
      defaults,
      state,
      panel: state.panel,
      closeMenus: () => undefined,
    });
  });
  act(() => write(result.current));
  const left = window.location.pathname + window.location.search;
  // A step of the reader, after which a close has no entry to step back over.
  window.dispatchEvent(new PopStateEvent("popstate"));
  unmount();
  return left;
}

/** The address left after the reader leaves a snapshot at `search`. */
function leftFrom(search: string): string {
  return written(search, ({ leaveSnapshot }) => leaveSnapshot());
}

test("leaving a publication for a newer one drops only the snapshot from the address", () => {
  const kept = "?view=changes&viewport=mobile";
  const snapshot = `&catalogueSnapshot=${"a".repeat(64)}`;
  assert.equal(leftFrom(kept + snapshot), pathname + kept);
  assert.equal(leftFrom(kept), pathname + kept);
});

/** Explicit defaults, an encoded space, an empty value and a bare key. */
const own = "viewport=both&view=all&label=A%20B&empty=&bare&tag=a%2Cb";

test("a panel that arrived with its address closes with the rest of it byte for byte", () => {
  for (const [search, closed] of [
    [`?panel=share&${own}`, `?${own}`],
    ["?viewport=both&panel=share&label=A%20B", "?viewport=both&label=A%20B"],
    ["?panel=share", ""],
  ] as const)
    assert.equal(
      written(search, ({ closePanel }) => closePanel()),
      pathname + closed,
    );
});

test("a panel opens and gives way to another with the rest of the address byte for byte", () => {
  for (const [search, opened] of [
    [`?${own}`, `?${own}&panel=share`],
    [`?panel=search&${own}`, `?panel=share&${own}`],
    ["", "?panel=share"],
  ] as const)
    assert.equal(
      written(search, ({ openPanel }) => openPanel("share")),
      pathname + opened,
    );
});
