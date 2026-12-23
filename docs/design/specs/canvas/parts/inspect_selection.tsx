import type { ReactNode } from "react";

import { mockLink } from "@mokly/mokly";

import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import { useDesignInstance } from "../../library/composition.js";
import { boxModel } from "../../library/inspector/box-model.js";
import { MetaRow } from "../../parts/metadata_row.js";

import {
  ElementDetailsNote,
  type ElementDetailsStatus,
} from "./element_details.js";
import { frameSize, type CanvasFrameSpec } from "./frames.js";
import { WrappingPath } from "./inspect.js";
import { contentSize, instanceSize, type CanvasInstance } from "./instances.js";
import { layerCounts, type LayerNode } from "./layers.js";
import {
  SelectionSection,
  type SelectionTabsState,
} from "./selection_section.js";

/**
 * The selected instance's component in a chip: a link to the Canvas artboard
 * that opens the component, as Open component does today, or else a picture
 * of the chip.
 */
function ComponentChip({ instance }: { instance: CanvasInstance }) {
  const name = (
    <>
      <CanvasGlyph name="component" size={12} />
      {instance.component}
    </>
  );
  return instance.componentPage === undefined ? (
    <span className="cv-ins-chip">{name}</span>
  ) : (
    <a className="cv-ins-chip" href={mockLink(instance.componentPage)}>
      {name}
    </a>
  );
}

/** The row with the size of a selection, in whole pixels. */
export function SizeRow({ height, width }: { height: number; width: number }) {
  return (
    <MetaRow label="Size" name="size" presentation="props">
      <code className="cv-value">
        {width} × {height}
      </code>
    </MetaRow>
  );
}

/** The source file of a selection, a quiet line at the end of Detail. */
function SourceFile({ path }: { path: string }) {
  return (
    <p className="cv-source">
      <CanvasGlyph name="document" size={13} />
      <span>
        <WrappingPath path={path} />
      </span>
    </p>
  );
}

/**
 * The Selection section with an instance selected. Detail holds its
 * size, its box model, and its component's source file, and Props the form
 * that edits the instance's props in place, or, without one, the props that
 * the instance record holds, to read. The Layers tree above
 * the section shows where the instance sits, and its row stands open on what
 * it holds. On a frame whose element details load or are not available, a
 * line under the head says so.
 */
export function InspectSelected({
  elementDetails,
  initial,
  instance,
  props,
  ...tabs
}: SelectionTabsState & {
  /** Why the frame's element details are not ready, if they are not. */
  elementDetails?: ElementDetailsStatus | undefined;
  /** The details open scrolled to the Selection section. */
  initial?: boolean | undefined;
  instance: CanvasInstance;
  /** The body of Props; the props of the instance record to read by default. */
  props?: ReactNode;
}) {
  const box = useDesignInstance("box-model");
  return (
    <SelectionSection
      {...tabs}
      chip={<ComponentChip instance={instance} />}
      detail={
        <>
          <dl className="cv-props">
            <SizeRow {...instanceSize(instance)} />
          </dl>
          <boxModel.Component
            moklyInstance={box}
            top={instance.padding.top}
            right={instance.padding.right}
            bottom={instance.padding.bottom}
            left={instance.padding.left}
            {...contentSize(instance)}
          />
          <SourceFile path={instance.source} />
        </>
      }
      frame={instance.frame.label}
      initial={initial}
      note={
        elementDetails === undefined ? undefined : (
          <ElementDetailsNote status={elementDetails} />
        )
      }
      props={
        props ?? (
          <dl className="cv-props">
            {instance.props.map((prop) => (
              <MetaRow
                key={prop.name}
                label={prop.name}
                name={`prop-${prop.name}`}
                presentation="props"
              >
                <code className="cv-value">{prop.value}</code>
              </MetaRow>
            ))}
          </dl>
        )
      }
    />
  );
}

/** The page, or the component of the saved variant, that a frame shows. */
export interface FrameSubject {
  kind: "component" | "screen";
  title: string;
  /** The entry's source file. */
  source: string;
}

/** The Components row: how many components the frame renders, and how often. */
function componentsText(nodes: readonly LayerNode[]): string {
  const { components, instances } = layerCounts(nodes);
  if (instances === 0) return "None";
  return `${components} in ${instances} ${instances === 1 ? "instance" : "instances"}`;
}

/**
 * The Selection section with a whole frame selected: the chip of the page,
 * or of the component whose variant the frame shows. Detail holds the
 * frame's size in whole pixels, the components on it, its box model, which
 * has no padding, and the entry's source file, and Props what the caller gives: the form that edits
 * the page or the variant, or its saved props.
 */
export function InspectFrameSelected({
  frame,
  initial,
  nodes,
  props,
  subject,
  ...tabs
}: SelectionTabsState & {
  frame: CanvasFrameSpec;
  /** The details open scrolled to the Selection section. */
  initial?: boolean | undefined;
  /** The layers of the frame's page, or none while its usage is not ready. */
  nodes?: readonly LayerNode[] | undefined;
  /** The body of Props. */
  props: ReactNode;
  subject: FrameSubject;
}) {
  const box = useDesignInstance("box-model");
  const size = frameSize(frame);
  return (
    <SelectionSection
      {...tabs}
      chip={
        <span className="cv-ins-chip" data-cv-kind={subject.kind}>
          <CanvasGlyph name={subject.kind} size={12} />
          {subject.title}
        </span>
      }
      detail={
        <>
          <dl className="cv-props">
            <SizeRow {...size} />
            {nodes === undefined ? null : (
              <MetaRow
                label="Components"
                name="frame-components"
                presentation="props"
              >
                {componentsText(nodes)}
              </MetaRow>
            )}
          </dl>
          <boxModel.Component
            moklyInstance={box}
            top={0}
            right={0}
            bottom={0}
            left={0}
            {...size}
          />
          <SourceFile path={subject.source} />
        </>
      }
      frame={frame.label}
      initial={initial}
      props={props}
    />
  );
}
