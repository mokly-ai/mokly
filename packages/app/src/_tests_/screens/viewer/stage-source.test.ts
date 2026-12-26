import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { ViewerSourceSnapshot } from "@mokly/viewer";

import { useStageSource } from "../../../screens/viewer/stage-source";
import type { StageSourceScope } from "../../../screens/viewer/stage-source";
import { shownCommit } from "../../../viewer/shown-commit";
import { publication } from "../../viewer/fixtures";
import { index } from "../../viewer/panels/palette-fixtures";

test("an in-place head change keeps the installed index and commit together", () => {
  const a = "a".repeat(40);
  const b = "b".repeat(40);
  const scope = (headSha: string): StageSourceScope => ({
    entry: { kind: "publication", publication: publication({ headSha }) },
    publicationRef: { kind: "branch", name: "main" },
  });
  const { result, rerender } = renderHook(
    ({ requested, key }) => useStageSource(key, requested),
    { initialProps: { requested: scope(a), key: "alias" } },
  );
  const at = (tag = result.current.tag): ViewerSourceSnapshot => ({
    index,
    tag,
    source: {},
    readDetail: async () => undefined,
  });
  const install = (snapshot: ViewerSourceSnapshot) => {
    act(() => result.current.onSourceChange({ kind: "installed", snapshot }));
  };
  const commit = () => {
    const shown = result.current.installed?.scope;
    return (
      shown &&
      shownCommit({
        entry: shown.entry,
        reference: shown.publicationRef,
        pullRequest: undefined,
      })?.commit
    );
  };
  const first = at();
  install(first);
  assert.equal(commit(), a);

  rerender({ requested: scope(b), key: "alias" });
  assert.equal(commit(), a);
  assert.ok(result.current.owns(first));

  const refreshed = {
    ...first,
    index: { ...index, revision: index.revision + 1 },
  };
  install(refreshed);
  assert.equal(result.current.installed?.snapshot, refreshed);
  assert.equal(commit(), a);
  assert.equal(result.current.owns(first), false);

  const next = at();
  install(next);
  assert.equal(result.current.installed?.snapshot, next);
  assert.equal(commit(), b);

  rerender({ requested: scope(b), key: "other address" });
  assert.equal(commit(), undefined);
  install(next);
  assert.equal(result.current.installed, undefined);
});
