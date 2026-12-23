/**
 * The Selection section's parts for a selected component instance: Detail
 * with its size, box model and component's source file, and Props with
 * the props and the slots that the instance's owner supplies.
 */

import { InspectHint } from "../inspect-panel/inspect-panel.js";
import { PropSlots } from "../props-panel/props-panel.js";

import { BoxModel, type BoxModelSizes } from "./box-model.js";
import {
  SelectionRow,
  SelectionValue,
  SizeRow,
  SourceLine,
  type SelectionSize,
} from "./selection-parts.js";

/** A selected component instance, as the Selection section shows it. */
export interface SelectedInstance {
  kind: "instance";
  /** The instance's component, and the address of the component's page. */
  component: { href?: string | undefined; title: string };
  /** The label of the frame where the reader selected the instance. */
  frame: string;
  /** The padding and the content size, when the frame measured them. */
  boxModel?: BoxModelSizes | undefined;
  /** The supplied props, each with its value as text. */
  props: readonly { name: string; value: string }[];
  /** The instance's size, when the frame measured it. */
  size?: SelectionSize | undefined;
  /** The slots that the instance fills, each with who supplies it. */
  slots?: readonly string[] | undefined;
  /** The component's source file. */
  source?: string | undefined;
}

export function InstanceDetail({ selection }: { selection: SelectedInstance }) {
  return (
    <>
      <dl className="mbk-inspect-props mbk-reset">
        <SizeRow size={selection.size} />
      </dl>
      {selection.boxModel === undefined ? null : (
        <BoxModel sizes={selection.boxModel} />
      )}
      {selection.source === undefined ? null : (
        <SourceLine glyph="document" path={selection.source} />
      )}
    </>
  );
}

export function InstanceProps({ selection }: { selection: SelectedInstance }) {
  return (
    <>
      {selection.props.length === 0 ? (
        <InspectHint>No props supplied.</InspectHint>
      ) : (
        <dl aria-label="Supplied props" className="mbk-inspect-props mbk-reset">
          {selection.props.map(({ name, value }) => (
            <SelectionRow key={name} label={name}>
              <SelectionValue>{value}</SelectionValue>
            </SelectionRow>
          ))}
        </dl>
      )}
      <PropSlots slots={selection.slots} />
    </>
  );
}
