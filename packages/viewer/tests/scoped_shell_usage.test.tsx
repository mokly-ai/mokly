import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { createCatalogue } from "../src/shell/catalogue.js";
import type { DetailDelivery } from "../src/shell/data_requests.js";
import { publicWorkspace } from "../src/shell/public_workspace.js";
import { RetryFocus } from "../src/shell/retry_focus.js";
import { shellFrameUsage } from "../src/shell/stage_sources.js";
import {
  endsHighlight,
  inspectionAvailability,
  WAITING_REASON,
} from "../src/shell/workspace_inspection_runtime.js";
import { WorkspacePropsSection } from "../src/shell/workspace_props.js";
import { useCaseRows, WorkspaceUsage } from "../src/shell/workspace_usage.js";

import {
  heldDetails,
  rawDetailFixtures,
  shellModelFixture,
} from "./catalogue_reader_fixture.js";

const COMPONENT = ["components/action", "components/action/default"];

/** The working model while the shell holds only the given entries' details. */
function holding(paths: readonly string[]) {
  const model = shellModelFixture(undefined, heldDetails(paths));
  return { catalogue: createCatalogue(model), model };
}

test("omitted usage becomes pending instead of unavailable in frames", () => {
  assert.deepEqual(shellFrameUsage({ status: "omitted" }), {
    status: "pending",
  });
  assert.deepEqual(shellFrameUsage({ status: "unavailable" }), {
    status: "unavailable",
  });
});

test("a workspace without its held detail derives no cross-route Usage or false empty state", () => {
  // Every other entry's detail is held; the routed component's is not.
  const { catalogue, model } = holding(
    Object.keys(rawDetailFixtures().current).filter(
      (path) => !COMPONENT.includes(path),
    ),
  );
  const entry = catalogue.byPath.get("components/action");
  assert.ok(entry?.kind === "component");
  const data = publicWorkspace(catalogue, model, entry);
  assert.deepEqual(data.usedBy, []);
  assert.deepEqual(data.affected, []);

  const loading = renderToStaticMarkup(
    <WorkspaceUsage
      data={data}
      delivery={{ status: "loading" }}
      useCases={[]}
    />,
  );
  assert.match(loading, /Loading usage…/);
  assert.doesNotMatch(loading, /No recorded consumers/);
  assert.doesNotMatch(loading, /mbk-inspect-count/);
  const replaced = renderToStaticMarkup(
    <WorkspaceUsage
      data={data}
      delivery={{ status: "replaced" }}
      useCases={[]}
    />,
  );
  assert.equal(replaced, loading);
  const checking = renderToStaticMarkup(
    <WorkspaceUsage
      data={data}
      delivery={{ status: "checking" }}
      useCases={[]}
    />,
  );
  assert.equal(checking, loading);

  let retries = 0;
  const failed = renderToStaticMarkup(
    <WorkspaceUsage
      data={data}
      delivery={{ status: "failed", retry: () => (retries += 1) }}
      useCases={[]}
    />,
  );
  assert.match(failed, /Usage couldn’t be loaded\./);
  assert.match(failed, />Try again</);
  assert.doesNotMatch(failed, /No recorded consumers/);
  assert.equal(retries, 0);
});

test("a screen lists its use cases before its detail arrives, and has no section without one", () => {
  const { catalogue, model } = holding([]);
  const screen = [...catalogue.byPath.values()].find(
    (entry) => entry.kind === "screen" && entry.useCasePaths.length > 0,
  );
  assert.ok(screen?.kind === "screen");
  const rows = useCaseRows(catalogue, screen);
  assert.deepEqual(
    rows.map(({ href, kind, title }) => ({ href, kind, title })),
    screen.useCasePaths.map((path) => ({
      href: `/view/${path}/`,
      kind: "use-case",
      title: catalogue.byPath.get(path)!.title,
    })),
  );
  const section = (useCases: typeof rows) =>
    renderToStaticMarkup(
      <WorkspaceUsage
        data={publicWorkspace(catalogue, model, screen)}
        delivery={{ status: "loading" }}
        useCases={useCases}
      />,
    );
  assert.ok(section(rows).includes(rows[0]!.title));
  assert.doesNotMatch(section(rows), /Loading usage/);
  assert.equal(section([]), "");
  const component = catalogue.byPath.get("components/action");
  assert.ok(component?.kind === "component");
  assert.deepEqual(useCaseRows(catalogue, component), []);
});

test("a workspace whose detail is not held shows the mockup's inspection waiting copy", () => {
  const { catalogue, model } = holding(COMPONENT);
  const entry = catalogue.byPath.get("product/browse/home");
  assert.ok(entry?.kind === "screen");
  const data = publicWorkspace(catalogue, model, entry);
  assert.equal(data.viewUsagePending, true);
  const views = data.views.filter(({ colorScheme }) => colorScheme === "light");

  const props = renderToStaticMarkup(
    <WorkspacePropsSection
      controls={null}
      data={data}
      delivery={{ status: "ready" }}
      focus={new RetryFocus()}
      target={undefined}
      unavailable={false}
    />,
  );
  assert.match(props, /Waiting for the component preview\./);
  assert.equal(
    inspectionAvailability(
      {
        comparisonActive: false,
        data,
        delivery: { status: "loading" },
        invalidSelection: false,
        views,
      },
      [],
    ).reason,
    "Waiting for the component preview.",
  );
});

test("a shown compare mode makes highlighting unavailable with its reason, and ends it", () => {
  const { catalogue, model } = holding(COMPONENT);
  const entry = catalogue.byPath.get("components/action");
  assert.ok(entry?.kind === "component");
  const data = publicWorkspace(catalogue, model, entry);
  const comparing = inspectionAvailability(
    {
      comparisonActive: true,
      data,
      delivery: { status: "ready" },
      invalidSelection: false,
      views: data.views,
    },
    [],
  );
  assert.deepEqual(comparing, {
    available: false,
    reason: "Choose Current to highlight components.",
  });
  assert.equal(endsHighlight(comparing), true);
});

test("each delivery state that brings no preview gives its reason, and keeps a highlight that is on", () => {
  const { catalogue, model } = holding(COMPONENT);
  const entry = catalogue.byPath.get("product/browse/home");
  assert.ok(entry?.kind === "screen");
  const data = publicWorkspace(catalogue, model, entry);
  const failed = { status: "failed", retry: () => {} } as const;
  const deliveries: readonly (readonly [DetailDelivery | undefined, string])[] =
    [
      [undefined, WAITING_REASON],
      [{ status: "checking" }, WAITING_REASON],
      [{ status: "loading" }, WAITING_REASON],
      [{ status: "ready" }, WAITING_REASON],
      [{ status: "replaced" }, WAITING_REASON],
      [failed, "This preview could not be loaded."],
    ];
  for (const [delivery, reason] of deliveries) {
    const availability = inspectionAvailability(
      {
        comparisonActive: false,
        data,
        delivery,
        invalidSelection: false,
        views: data.views,
      },
      [],
    );
    assert.equal(availability.reason, reason, String(delivery?.status));
    assert.equal(endsHighlight(availability), false, String(delivery?.status));
  }
});

test("a held view whose frame still loads after a failed refresh waits for its preview", () => {
  const { catalogue, model } = holding(["product/browse/home"]);
  const entry = catalogue.byPath.get("product/browse/home");
  assert.ok(entry?.kind === "screen");
  const data = publicWorkspace(catalogue, model, entry);
  assert.equal(data.viewUsagePending, undefined);
  const { reason } = inspectionAvailability(
    {
      comparisonActive: false,
      data,
      delivery: { status: "failed", retry: () => {} },
      invalidSelection: false,
      views: data.views,
    },
    [],
  );
  assert.equal(reason, WAITING_REASON);
});

test("highlighting ends for a cause that no load removes", () => {
  assert.equal(
    endsHighlight({ available: false, reason: "This preview is unavailable." }),
    true,
  );
  assert.equal(endsHighlight({ available: true }), false);
});
