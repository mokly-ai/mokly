/** One canvas frame of each kind in the fixture catalogue, for unit tests. */

import assert from "node:assert/strict";

import type { ReactNode } from "react";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { CanvasReadingStage } from "../src/shell/canvas_reading.js";
import { CanvasUseCaseFrame } from "../src/shell/canvas_use_case_frame.js";
import {
  openingUseCaseChoice,
  useCaseFrames,
} from "../src/shell/canvas_use_case_frames.js";
import { createCatalogue } from "../src/shell/catalogue.js";

import { canvasPlans } from "./canvas_frame_fixture.js";
import { shellModelFixture } from "./catalogue_reader_fixture.js";

/** One live frame of each kind, with the path of the canvas that holds it. */
export function liveFrames(): {
  kind: string;
  path: string;
  node: ReactNode;
}[] {
  const model = shellModelFixture();
  const catalogue = createCatalogue(model);
  const [screenPlan] = canvasPlans("product/browse/home");
  const tour = model.useCases.find((useCase) => useCase.path === "tour");
  assert.ok(screenPlan && tour);
  const [step] = useCaseFrames(model.screens, tour, openingUseCaseChoice(true));
  const guide = catalogue.byPath.get("guide");
  assert.ok(step && (guide?.kind === "page" || guide?.kind === "document"));
  return [
    {
      kind: "screen",
      path: screenPlan.entry.path,
      node: (
        <CanvasLiveFrame
          hasDarkFragments={false}
          plan={screenPlan}
          size={DESKTOP_FRAME_SIZE}
        />
      ),
    },
    {
      kind: "use-case step",
      path: "tour",
      node: (
        <CanvasUseCaseFrame
          hasDarkFragments={false}
          plan={step}
          size={DESKTOP_FRAME_SIZE}
        />
      ),
    },
    {
      kind: "reading",
      path: guide.path,
      node: <CanvasReadingStage catalogue={catalogue} entry={guide} />,
    },
  ];
}
