/**
 * A standalone Serve shell on a screen that renders one Action and one
 * Toolbar, whose schemas a test changes with each publication.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import {
  VIEWER_DIRECTORY,
  type CatalogueReadModel,
  type ComponentControl,
  type EntryDetailV6,
  type FamilyDetailFile,
} from "@mokly/model";

import { decodeEntryDetail } from "../src/catalogue/detail_reader.js";
import type { InstanceOverrides } from "../src/components/render_types.js";
import { EDIT_DEBOUNCE_MS } from "../src/shell/component_edit_lifecycle.js";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { flush, liveDescriptor } from "./data_fakes.js";
import { openPropsTab } from "./props_tab.js";
import {
  HOME,
  homeDetail,
  LIVE_GENERATION,
  publication,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

export const ACTION = "components/action";
export const TOOLBAR = "components/toolbar";

/** The prop schema and the controls of one component. */
export interface ComponentShape {
  properties: Record<string, object>;
  required?: readonly string[];
  controls: Record<string, ComponentControl>;
}

/** The Action before each publication: a short label, a hint, and a size. */
export const FIRST_ACTION: ComponentShape = {
  properties: {
    label: { type: "string", maxLength: 10 },
    hint: { type: "string" },
    size: { type: "string" },
  },
  required: ["label"],
  controls: {
    label: { kind: "text", label: "Label", maxLength: 10 },
    hint: { kind: "text", label: "Hint" },
    size: {
      kind: "select",
      label: "Size",
      options: [
        { label: "Small", value: "s" },
        { label: "Large", value: "l" },
      ],
    },
  },
};

const TOOLBAR_SHAPE: ComponentShape = {
  properties: { title: { type: "string" } },
  required: ["title"],
  controls: { title: { kind: "text", label: "Title" } },
};

/** The file of a component's family with this shape. */
function componentDetail(
  path: string,
  revision: number,
  detailId: string,
  shape: ComponentShape,
): EntryDetailV6 {
  const detail: FamilyDetailFile = detailFileFixture({ path: ACTION });
  return {
    ...detail,
    path,
    detailId,
    revision,
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: shape.properties,
      required: [...(shape.required ?? [])],
    },
    controls: shape.controls,
    controlOrder: Object.keys(shape.controls),
    entries: detail.entries.map((entry) => ({
      ...entry,
      path: entry.path.replace(ACTION, path),
    })),
  } as EntryDetailV6;
}

/** The index of a revision whose Action has this detail file, or is gone. */
function indexOf(revision: number, actionId: string | undefined) {
  return publication(revision, (index) => {
    const components = index.components as unknown as {
      path: string;
      variantOf?: string;
      detailId?: string;
      title: string;
    }[];
    const toolbar = components
      .filter(({ path }) => path.startsWith(ACTION))
      .map((component) => ({
        ...structuredClone(component),
        path: component.path.replace(ACTION, TOOLBAR),
        ...(component.variantOf ? { variantOf: TOOLBAR } : {}),
        ...(component.detailId ? { detailId: "b".repeat(64) } : {}),
        ...(component.path === ACTION ? { title: "Toolbar" } : {}),
      }));
    const action = components.find(({ path }) => path === ACTION);
    assert.ok(action);
    if (actionId) action.detailId = actionId;
    else index.tree = index.tree.filter(({ path }) => path !== "components");
    index.components = [
      ...components.filter(({ path }) => actionId || !path.startsWith(ACTION)),
      ...toolbar,
    ] as unknown as typeof index.components;
  });
}

/** The screen, whose frames render a Toolbar and, unless it is gone, an Action. */
function screenDetail(
  revision: number,
  hasAction = true,
  edit?: (detail: FamilyDetailFile) => void,
) {
  return homeDetail(revision, (detail) => {
    edit?.(detail);
    const records = {
      instances: [
        {
          id: "details",
          componentId: ACTION,
          owner: { kind: "entry" },
          props: { label: ["string", "Open"], hint: ["string", "Soon"] },
        },
        {
          id: "tools",
          componentId: TOOLBAR,
          owner: { kind: "entry" },
          props: { title: ["string", "Tools"] },
        },
      ],
      slots: [],
      ranges: [
        { id: "r-0", target: { kind: "instance", instance: 0 } },
        { id: "r-1", target: { kind: "instance", instance: 1 } },
      ],
    };
    detail.records = records as unknown as typeof detail.records;
    for (const view of detail.entries[0]!.views)
      view.usage = {
        status: "ready",
        instances: hasAction ? [0, 1] : [1],
        slots: [],
        ranges: hasAction ? [0, 1] : [1],
      } as unknown as typeof view.usage;
  });
}

/** The id of the detail file that holds the Action of a revision. */
const actionId = (revision: number): string => String(revision + 1).repeat(64);

/**
 * Mount the shell with live editing on the screen, at `url`, and answer the
 * loads of the forms. `edit` changes each detail file of the screen.
 */
export async function mountInstanceEdits(
  t: TestContext,
  edit?: (detail: FamilyDetailFile) => void,
  url?: string,
) {
  registerShellDocument(t, url);
  const shell = await renderPublicationShell(indexOf(0, actionId(0)), [
    screenDetail(0, true, edit),
  ]);
  const { source, view } = shell;
  const live = source.live;
  assert.ok(live);
  const settle = (action: () => void) =>
    act(async () => {
      action();
      await flush();
    });
  await settle(() =>
    live.descriptor().resolve(liveDescriptor(LIVE_GENERATION)),
  );
  fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const answer = (path: string, detail: EntryDetailV6) =>
    settle(() => source.detail(path).resolve(detail));
  const usage = decodeEntryDetail(screenDetail(0)[1])[0]!.views[0]!.usage;
  assert.ok(usage?.status === "ready");
  let revision = 0;
  let file = actionId(0);
  const form = () => within(view.getByRole("tabpanel", { name: "Props" }));
  return {
    ...shell,
    form,
    settle,
    /** Select a component of the screen, and show its form. */
    async choose(name: RegExp) {
      await settle(() =>
        fireEvent.click(view.getAllByRole("treeitem", { name })[0]!),
      );
      openPropsTab(view.container);
    },
    async answerAction(shape: ComponentShape) {
      await answer(ACTION, componentDetail(ACTION, revision, file, shape));
    },
    async answerToolbar() {
      await answer(
        TOOLBAR,
        componentDetail(TOOLBAR, revision, "b".repeat(64), TOOLBAR_SHAPE),
      );
    },
    async failAction() {
      await settle(() => source.detail(ACTION).reject(new Error("offline")));
    },
    /**
     * Install the next revision, without an Action, or with one whose file is
     * a new one, the same one, or the first one again.
     */
    async publishNext(
      hasAction = true,
      next: "first" | "new" | "same" = "new",
    ) {
      revision += 1;
      if (next !== "same") file = actionId(next === "first" ? 0 : revision);
      const id = hasAction ? file : undefined;
      await shell.publish(
        indexOf(revision, id),
        screenDetail(revision, hasAction, edit),
      );
      await settle(() => {});
    },
    /**
     * Publish a new file of the Action, and answer its load from the
     * publication after that one. The shell installs the index of that one,
     * which `change` edits, while the file of the screen still loads.
     */
    async loadActionAhead(change?: (index: CatalogueReadModel) => void) {
      await this.publishNext();
      revision += 1;
      await this.answerAction(FIRST_ACTION);
      const index = indexOf(revision, file);
      change?.(index);
      await settle(() => source.index().resolve(index));
    },
    /** Answer the load of the screen's file. */
    answerScreen: (at = revision) =>
      answer(HOME, screenDetail(at, true, edit)[1]),
    async failScreen() {
      await settle(() => source.detail(HOME).reject(new Error("offline")));
    },
    /** End the debounce of typed text, so its render runs. */
    endDebounce: () => settle(() => t.mock.timers.tick(EDIT_DEBOUNCE_MS)),
    /** The instance edits of the running renders, by component path. */
    sent() {
      const running = live.renders.filter(({ signal }) => !signal.aborted);
      const edits = running.map(({ input }) =>
        Object.fromEntries(
          Object.values(
            input.request.instances ??
              ({} as Record<string, InstanceOverrides>),
          ).map(({ componentPath, overrides }) => [componentPath, overrides]),
        ),
      );
      for (const other of edits) assert.deepEqual(other, edits[0]);
      return edits[0];
    },
    /** Accept every running render. */
    async accept() {
      const renders = live.renders.splice(0);
      await settle(() => {
        for (const [index, pending] of renders.entries())
          pending.resolve({
            renderId: `r-${index}`,
            revision,
            previewUrl: `/${VIEWER_DIRECTORY}/components/renders/r-${index}/index.html`,
            props: {},
            usage,
          });
      });
    },
  };
}
