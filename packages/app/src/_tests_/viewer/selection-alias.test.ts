import assert from "node:assert/strict";
import { test } from "node:test";

import { referenceResolutionHref } from "../../viewer/carried-address";
import { readViewerState } from "../../viewer/selection";

import { defaults } from "./fixtures";

test("a resolution keeps History open on the branch at the resolved commit", () => {
  const search = "?branch=main&panel=history";
  const ready = { ...defaults, publication: true };
  const initial = readViewerState(
    Object.fromEntries(new URLSearchParams(search)),
    ready,
  );
  const path =
    "/acme/website/branches/main?commit=76d15b689ce73bad1e39aa6323368134c7785b1e";
  const href = referenceResolutionHref(
    path,
    search,
    initial.state,
    ready,
    initial.corrected,
  );
  assert.equal(href, path + "&panel=history");
  const resolved = readViewerState(
    Object.fromEntries(new URLSearchParams(href.split("?")[1])),
    ready,
  );
  assert.equal(resolved.state.panel, "history");
  assert.equal(resolved.corrected, false);
});
