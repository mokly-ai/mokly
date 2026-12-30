import { mockLink } from "@mokly/mokly";

import { CanvasStepHead } from "../../../../../../packages/ui/src/canvas-frame/step-head.js";
import { canvasFrame } from "../../../library/canvas/canvas-frame.js";
import {
  DesignInstances,
  optional,
  useDesignInstance,
} from "../../../library/composition.js";
import { DepictedViewScope } from "../../../parts/depicted_view.js";
import type { CanvasEntry } from "../../parts/entries.js";
import { FilterStates, type ShownFrames } from "../../parts/filter_states.js";
import { stageTags, type CanvasFrameSpec } from "../../parts/frames.js";
import { ZoomPlace } from "../../parts/keys.js";
import { LateStatus, lateFrames, lateState } from "../../parts/late_frames.js";
import { pickerFrames } from "../../parts/picked_frames.js";
import { EntryStatus, FramePicker } from "../../parts/stage.js";

import {
  severalViews,
  showsFrame,
  tourFit,
  type UseCaseStep,
} from "./steps.js";

/**
 * The frame picker's options of a step: its number and its title, and, where
 * each step shows several frames, one option for each with the frame's name.
 */
function stepOptions(step: UseCaseStep, chosen: ShownFrames | undefined) {
  const id = `step-${step.number}`;
  const label = `${step.number} · ${step.title}`;
  if (chosen === undefined || !severalViews(chosen)) return [{ id, label }];
  return pickerFrames(step.frames())
    .filter((frame) => showsFrame(chosen, frame))
    .map((frame) => ({
      id: `${id}-${frame.id}`,
      label: `${label} · ${frame.label}`,
    }));
}

/**
 * One step frame: the step screen's view of one viewport and scheme, named
 * by the step's number and title, whose title opens the step's screen, with
 * the step's description below its label. Under the step's head, the frame is
 * named by its viewport and scheme.
 */
function StepFrame({
  frame,
  headed,
  step,
  zoom,
}: {
  frame: CanvasFrameSpec;
  /** Whether the frame stands under its step's head. */
  headed: boolean;
  step: UseCaseStep;
  zoom: number;
}) {
  return (
    <div className="cv-frame-slot">
      <canvasFrame.Component
        moklyInstance={useDesignInstance(`frame-${frame.id}`)}
        kind={frame.kind}
        scheme={frame.scheme}
        label={headed ? frame.label : step.title}
        width={frame.width}
        height={frame.height}
        zoom={zoom / 100}
        {...(headed
          ? {}
          : {
              step: step.number,
              screenDestination: step.screen,
              description: step.description,
            })}
        {...optional("late", lateState(frame))}
      >
        {frame.content}
      </canvasFrame.Component>
    </div>
  );
}

/**
 * The compact form's entry bar of a use case: its title tag and its change
 * status, with no kind tag, and the frame picker, which lists the steps by
 * number and title, each view apart where each step shows several, and shows
 * the picked step. The catalogue index names the steps, so the picker lists them also while the route's details load.
 */
export function UseCaseEntryBar({
  chosen,
  entry,
  picked,
  steps,
}: {
  /** The views that each step shows: one by default. */
  chosen?: ShownFrames | undefined;
  entry: CanvasEntry;
  /** The step that the picker shows, by its number. */
  picked: number;
  steps: readonly UseCaseStep[];
}) {
  const options = steps.map((step) => stepOptions(step, chosen));
  return (
    <div className="cv-entry-bar" data-cv-kind={entry.kind}>
      <span className="cv-entry-title">
        <span className="cv-title-tag">{entry.title}</span>
        <EntryStatus entry={entry} name="entry-status" />
      </span>
      <FramePicker
        frames={options.flat()}
        kind={entry.kind}
        picked={options[picked - 1]?.[0]?.id ?? `step-${picked}`}
      />
    </div>
  );
}

/** The zoom pill, which names the fitted zoom of the filter's state. */
export function TourZoom({ chosen }: { chosen: ShownFrames }) {
  return (
    <FilterStates chosen={chosen} filtered>
      {(shown) => <ZoomPlace hint={undefined} zoom={tourFit(shown)} />}
    </FilterStates>
  );
}

interface UseCaseStageProps {
  entry: CanvasEntry;
  steps: readonly UseCaseStep[];
  /** The viewports and the schemes that the artboard opens with. */
  chosen: ShownFrames;
  /** The compact form shows one frame alone, which names its step itself. */
  compact: boolean;
  /**
   * Whether the artboard draws the Frames filter, whose toggles then show
   * the stage of each of their states. A phone draws none while its panel
   * sheet is closed.
   */
  filtered: boolean;
  /** The step that the compact frame picker shows: the first by default. */
  picked?: number | undefined;
  /** Every step frame is late on a first page load, so it holds no page. */
  late?: boolean | undefined;
}

/**
 * A use case on the canvas: one section whose head names the use case, its
 * path and its change status, with no kind tag, and one block for each step,
 * in step order, in one row at one fitted zoom, whose frames draw no tags
 * below 60%. A block holds the step's shown frames as a screen's section
 * does, Desktop beside Mobile and Light above Dark, and with several, the
 * step's head. The compact form's entry bar names the use case, and its frame
 * picker lists the steps by number and title and shows the picked step's
 * frame alone. While its frames are late, the stage holds one status for a
 * screen reader.
 */
export function UseCaseStage(props: UseCaseStageProps) {
  return (
    <FilterStates chosen={props.chosen} filtered={props.filtered}>
      {(shown) => <ShownStage {...props} shown={shown} />}
    </FilterStates>
  );
}

/** The use case's entry bar and its section in one state of the filter. */
function ShownStage({
  compact,
  entry,
  late = false,
  picked = 1,
  shown,
  steps,
}: UseCaseStageProps & { shown: ShownFrames }) {
  const headed = !compact && severalViews(shown);
  const zoom = tourFit(shown);
  const framesOf = (step: UseCaseStep) => {
    const frames = step.frames().filter((frame) => showsFrame(shown, frame));
    return late ? lateFrames(frames) : frames;
  };
  return (
    <>
      <UseCaseEntryBar
        chosen={shown}
        entry={entry}
        picked={picked}
        steps={steps}
      />
      <div
        className="cv-view"
        data-cv-kind={entry.kind}
        data-cv-tags={stageTags(zoom)}
      >
        <div className="cv-section" data-cv-kind={entry.kind}>
          <div className="cv-section-head">
            <span className="cv-title-tag">{entry.title}</span>
            <span className="cv-path-chip">{entry.path}</span>
            <EntryStatus entry={entry} name="section-status" />
          </div>
          <div
            className="cv-frames"
            data-cv-headed={headed ? "" : undefined}
            data-cv-kind={entry.kind}
          >
            {steps.map((step) => (
              <div
                className="cv-step"
                data-cv-step={step.number}
                key={step.name}
              >
                {headed ? (
                  <div className="cv-step-head">
                    <CanvasStepHead
                      description={step.description}
                      link={{
                        href: mockLink(step.screen),
                        label: `${step.title}, ${step.title} screen`,
                      }}
                      step={step.number}
                      title={step.title}
                    />
                  </div>
                ) : null}
                <DesignInstances name={step.name}>
                  <DepictedViewScope view={step.view}>
                    {framesOf(step).map((frame) => (
                      <StepFrame
                        frame={frame}
                        headed={headed}
                        key={frame.id}
                        step={step}
                        zoom={zoom}
                      />
                    ))}
                  </DepictedViewScope>
                </DesignInstances>
              </div>
            ))}
          </div>
        </div>
        <LateStatus frames={steps.flatMap(framesOf)} />
      </div>
    </>
  );
}
