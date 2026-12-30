import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";

import { useViewerCatalogue } from "../../../screens/viewer/viewer-catalogue";
import { catalogueReads } from "../../../viewer/catalogue-source.web";
import type { ViewerEntry } from "../../../viewer/entry";
import { LiveScreens } from "../../../viewer/live-screens";
import { CatalogueSourceContext } from "../../../viewer/source-context";
import { createCatalogueSources } from "../../../viewer/source-store";
import { host, indexFile } from "../../viewer/catalogue-source-fixture";
import { publication } from "../../viewer/fixtures";
import { project } from "../../viewer/stage-view-fixtures";

const index = "/mokly-viewer/index.json";
const headSha = "3e1f9a4e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
const entry: ViewerEntry = {
  kind: "publication",
  publication: publication({ headSha }),
};

/** Open the publication on a host, and give what the stage shows at each step. */
async function shows(refusals: Record<string, number[]>) {
  const { transport } = host({ [index]: indexFile }, refusals);
  const sources = createCatalogueSources(catalogueReads(transport));
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      CatalogueSourceContext.Provider,
      { value: sources },
      children,
    );
  const open = { ...project, visibility: "public" } as const;
  const hook = renderHook(
    () => useViewerCatalogue(open, entry, false, new LiveScreens()),
    {
      wrapper,
    },
  );
  const opening = hook.result.current.shown;
  await act(async () => new Promise((done) => setImmediate(done)));
  const { shown, state } = hook.result.current;
  hook.unmount();
  return { opening, shown, read: state.read.status };
}

test("a publication shows its screens once its catalogue is ready, and none after a failed read", async () => {
  assert.deepEqual(await shows({}), {
    opening: undefined,
    shown: { kind: "published", sha: "3e1f9a4" },
    read: "ready",
  });
  assert.deepEqual(await shows({ [index]: [503] }), {
    opening: undefined,
    shown: undefined,
    read: "failed",
  });
});
