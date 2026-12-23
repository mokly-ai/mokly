import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";
import { createElement } from "react";

import {
  KeptPaletteReadsScope,
  useKeptPaletteReads,
} from "../../../viewer/panels/kept-reads";
import type { KeptPaletteReads } from "../../../viewer/panels/kept-reads";

test("the kept answers last while the reader stays, and go when the reader signs out", () => {
  let reads: KeptPaletteReads | undefined;
  function Page() {
    reads = useKeptPaletteReads();
    return null;
  }
  const scope = (reader?: string) =>
    createElement(KeptPaletteReadsScope, {
      reader,
      children: createElement(Page),
    });
  const refs = { branches: [], pullRequests: [], truncated: false };
  const view = render(scope("reader"));
  reads?.refs.set("project", refs as never);
  view.rerender(scope("reader"));
  assert.equal(reads?.refs.size, 1);
  view.rerender(scope());
  assert.equal(reads?.refs.size, 0);
});
