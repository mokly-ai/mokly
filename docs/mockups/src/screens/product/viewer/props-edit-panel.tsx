import type { Viewport } from "@mokly/mokly";
import { ControlsPanel, SavedPropsPanel } from "@mokly/ui/controls-panel";
import { InspectPanel } from "@mokly/ui/inspect-panel";
import { InspectSelection } from "@mokly/ui/inspect-selection";
import { InspectSplit, LayersTree } from "@mokly/ui/layers-tree";
import type { LayersTreeRow } from "@mokly/ui/layers-tree";
import { PropField, PropFields } from "@mokly/ui/prop-field";
import { PropValues } from "@mokly/ui/props-panel";

import type { HeroProp } from "../../../fixtures/prop-edit";
import {
  heroEdit,
  heroInstance,
  propEditCopy,
} from "../../../fixtures/prop-edit";
import { useMockupRenderContext } from "../../../render-context";

import { pickedFrame, screenFrames } from "./published-frames";
import type { ScreenFrame } from "./published-frames";
import { closedSheet, RightPanel } from "./published-panel";

/**
 * What the Props tab of the selected hero holds: the edit form with Cal's
 * edit, the same form after editing could not start, or the saved props of
 * a reader who can start no live screens.
 */
export type PropsForm = "editing" | "failed" | "read-only";

/**
 * The value that the form holds for one prop, Cal's edit or the saved one,
 * as the package's control takes it: a select's value is its choice's index.
 */
function valueOf(prop: HeroProp): string {
  const value = prop.name === heroEdit.name ? heroEdit.value : prop.saved;
  if (prop.control.kind === "text") return value;
  return String(prop.control.options.indexOf(value));
}

/** The hero's fields, each the package's prop field, with the edit marked. */
function HeroFields({ disabled }: { disabled: boolean }) {
  return (
    <PropFields>
      {heroInstance.props.map((prop) => (
        <PropField
          key={prop.name}
          control={
            prop.control.kind === "select"
              ? { ...prop.control, placeholder: propEditCopy.chooseValue }
              : prop.control
          }
          description=""
          disabled={disabled}
          edited={prop.name === heroEdit.name}
          id={"mkc-prop-" + prop.name}
          label={prop.label}
          name={prop.name}
          optional={false}
          supplied
          value={valueOf(prop)}
          wording={{
            set: propEditCopy.set(prop.label),
            setAction: propEditCopy.setAction,
            notSet: propEditCopy.notSet,
            undo: propEditCopy.undo(prop.label),
          }}
        />
      ))}
    </PropFields>
  );
}

/**
 * The Props tab's body: the package's edit form, with Try again after a
 * failed start, or the package's saved props with the reason that they are
 * read-only.
 */
function HeroProps({ form }: { form: PropsForm }) {
  if (form === "read-only")
    return (
      <SavedPropsPanel
        heading={propEditCopy.readonlyHeading}
        notice={propEditCopy.noMinutes}
        title={heroInstance.component}
      >
        <PropValues
          values={heroInstance.props.map((prop) => ({
            name: prop.label,
            value: prop.saved,
          }))}
        />
      </SavedPropsPanel>
    );
  return (
    <ControlsPanel
      dirty
      wording={{
        edited: propEditCopy.edited,
        heading: propEditCopy.heading,
        reset: "Reset to " + heroInstance.component,
      }}
      {...(form === "failed"
        ? {
            start: {
              status: "failed",
              action: propEditCopy.retry,
              text: propEditCopy.failed,
            },
          }
        : {})}
    >
      <HeroFields disabled={form === "failed"} />
    </ControlsPanel>
  );
}

/**
 * The Layers tree of the shown frames: the frame that holds the selection is
 * open, with the hero marked, and edited where the form holds an edit.
 */
function layerRows(
  frames: readonly ScreenFrame[],
  edited: boolean,
): LayersTreeRow[] {
  return frames.flatMap((frame, index): LayersTreeRow[] => {
    const row: LayersTreeRow = {
      id: frame.key,
      depth: 0,
      disclosure: index === 0 ? "open" : "closed",
      layer: { kind: "frame", name: frame.label, glyph: frame.viewport },
    };
    if (index > 0) return [row];
    return [
      row,
      {
        id: frame.key + "-hero",
        depth: 1,
        disclosure: "none",
        layer: {
          kind: "component",
          title: heroInstance.component,
          instanceId: heroInstance.instanceId,
        },
        marked: true,
        edited,
      },
    ];
  });
}

/**
 * The right panel on Inspect with the hero of the first frame selected:
 * the package's Layers tree over Selection, whose Props tab shows, as the
 * viewer composes Inspect. A phone shows it in the panel's open sheet.
 */
export function PropsInspect({
  viewport,
  form,
}: {
  viewport: Viewport;
  form: PropsForm;
}) {
  const { colorScheme } = useMockupRenderContext();
  const frames =
    viewport === "mobile" ? [pickedFrame(colorScheme)] : screenFrames;
  const frame = frames[0] ?? pickedFrame(colorScheme);
  return (
    <RightPanel
      changes
      shown="inspect"
      sheet={
        viewport === "mobile" ? { ...closedSheet, open: true } : closedSheet
      }
    >
      <InspectSplit
        layers={
          <LayersTree
            count={frames.length === 1 ? "1 frame" : frames.length + " frames"}
            head={{}}
            interactive={false}
            rows={layerRows(frames, form !== "read-only")}
            {...(viewport === "mobile" ? {} : { separator: {} })}
          />
        }
      >
        <InspectPanel>
          <InspectSelection
            selection={{
              kind: "instance",
              component: { title: heroInstance.component },
              frame: frame.label,
              props: heroInstance.props.map((prop) => ({
                name: prop.name,
                value: prop.saved,
              })),
            }}
            tab="props"
            props={<HeroProps form={form} />}
          />
        </InspectPanel>
      </InspectSplit>
    </RightPanel>
  );
}
