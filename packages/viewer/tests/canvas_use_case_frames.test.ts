import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import {
  openingUseCaseChoice,
  useCaseBlocks,
  useCaseFrames,
  type UseCaseFramePlan,
} from "../src/shell/canvas_use_case_frames.js";

import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";

const OFF = { dark: false, desktop: false, light: false, mobile: false };

/** Give the Details screen of the fixture a dark render of each view. */
function withDarkDetails(index: CatalogueReadModel): void {
  const details = index.screens.find(
    (screen) => screen.path === "product/browse/details",
  )!;
  details.colorSchemes = ["light", "dark"];
  details.views = details.views.flatMap((view) => [
    view,
    { ...view, colorScheme: "dark" as const },
  ]);
}

/** The frames that the choice shows of the fixture's use case. */
function tourFrames(
  choice: Parameters<typeof useCaseFrames>[2],
  edit?: (index: CatalogueReadModel) => void,
) {
  const model = shellModelFixture(indexFixture(edit));
  const tour = model.useCases.find((useCase) => useCase.path === "tour");
  assert.ok(tour);
  return useCaseFrames(model.screens, tour, choice).filter(
    ({ hidden }) => !hidden,
  );
}

/** What a reader sees of each step frame, and the view that it shows. */
function shown(frames: readonly UseCaseFramePlan[]) {
  return frames.map((frame) => ({
    cell: [frame.column, frame.row],
    description: frame.step.description,
    key: frame.key,
    label: frame.label,
    lightOnly: frame.step.lightOnly,
    scheme: frame.scheme,
    screen: frame.entry.path,
    title: frame.step.title,
    view: frame.view && `${frame.view.viewport} ${frame.view.colorScheme}`,
  }));
}

test("a use case opens on Desktop and Light at the layout breakpoint, and on Mobile and Light below it", () => {
  assert.deepEqual(openingUseCaseChoice(true), {
    ...OFF,
    desktop: true,
    light: true,
  });
  assert.deepEqual(openingUseCaseChoice(false), {
    ...OFF,
    light: true,
    mobile: true,
  });
});

test("a use case's steps stand in step order in one row, each named by its number and title", () => {
  assert.deepEqual(shown(tourFrames({ ...OFF, desktop: true, light: true })), [
    {
      cell: [0, 0],
      description: "The landing screen.",
      key: "step-0-desktop-light",
      label: "1 · Start",
      lightOnly: false,
      scheme: "light",
      screen: "product/browse/home",
      title: "Start",
      view: "desktop light",
    },
    {
      cell: [1, 0],
      description: "Details for one item.",
      key: "step-1-desktop-light",
      label: "2 · Details",
      lightOnly: false,
      scheme: "light",
      screen: "product/browse/details",
      title: "Details",
      view: "desktop light",
    },
  ]);
  // The compact layout shows each step's Mobile view.
  assert.deepEqual(
    tourFrames({ ...OFF, light: true, mobile: true }).map(({ kind, view }) => [
      kind,
      view?.viewport,
    ]),
    [
      ["mobile", "mobile"],
      ["mobile", "mobile"],
    ],
  );
});

test("under Dark, a step whose screen has no dark view keeps its Light view and says so", () => {
  const frames = tourFrames(
    { ...OFF, dark: true, desktop: true },
    withDarkDetails,
  );
  assert.deepEqual(
    frames.map((frame) => ({
      label: frame.label,
      lightOnly: frame.step.lightOnly,
      scheme: frame.scheme,
      view: frame.view && `${frame.view.viewport} ${frame.view.colorScheme}`,
    })),
    [
      {
        label: "1 · Start",
        lightOnly: true,
        scheme: "light",
        view: "desktop light",
      },
      {
        label: "2 · Details",
        lightOnly: false,
        scheme: "dark",
        view: "desktop dark",
      },
    ],
  );
});

test("with every view chosen, each step is a block of Desktop beside Mobile and Light above Dark, and a step without a dark view shows its Light views once", () => {
  const frames = tourFrames(
    { dark: true, desktop: true, light: true, mobile: true },
    withDarkDetails,
  );
  assert.deepEqual(
    frames.map(({ column, label, row, step }) => [
      column,
      row,
      label,
      step.lightOnly,
    ]),
    [
      [0, 0, "1 · Start · Desktop · Light", false],
      [1, 0, "1 · Start · Mobile · Light", false],
      [2, 0, "2 · Details · Desktop · Light", false],
      [2, 1, "2 · Details · Desktop · Dark", false],
      [3, 0, "2 · Details · Mobile · Light", false],
      [3, 1, "2 · Details · Mobile · Dark", false],
    ],
  );
  assert.deepEqual(
    useCaseBlocks(frames)?.map(({ column, span, step }) => [
      column,
      span,
      step.title,
    ]),
    [
      [0, 2, "Start"],
      [2, 2, "Details"],
    ],
  );
});

test("a step whose screen the catalogue does not hold has no frame, and the row closes up", () => {
  const model = shellModelFixture(indexFixture());
  const tour = model.useCases.find((useCase) => useCase.path === "tour");
  assert.ok(tour);
  const frames = useCaseFrames(
    model.screens.filter((screen) => screen.path !== "product/browse/home"),
    tour,
    { ...OFF, desktop: true, light: true },
  ).filter(({ hidden }) => !hidden);
  assert.deepEqual(
    frames.map(({ column, label, step }) => [column, label, step.index]),
    [[0, "2 · Details", 1]],
  );
});
