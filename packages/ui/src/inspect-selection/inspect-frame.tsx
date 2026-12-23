/**
 * The Selection section's Detail for a selected frame: its size, the
 * components on it, its box model, which has no padding, and the entry's
 * source file.
 */

import { count } from "../count/count.js";

import { BoxModel } from "./box-model.js";
import {
  SelectionRow,
  SizeRow,
  SourceLine,
  type SelectionSize,
} from "./selection-parts.js";

/** A selected frame of the canvas: a page's frame, or a variant's. */
export interface SelectedFrame {
  kind: "frame";
  /** The instances on the frame and their components, once they are known. */
  components?: { instances: number; components: number } | undefined;
  /** The page, or the component of the variant, that the frame shows. */
  entry: { kind: "component" | "screen"; title: string };
  /** The frame's label, such as `Mobile · Light` or `Disabled · Light`. */
  frame: string;
  /** The frame's size, while the canvas draws it. */
  size?: SelectionSize | undefined;
  /** The entry's source file. */
  source?: string | undefined;
}

/** A frame has no padding of its own around its page. */
const NO_PADDING = { bottom: 0, left: 0, right: 0, top: 0 };

export function FrameDetail({ selection }: { selection: SelectedFrame }) {
  const { components, size } = selection;
  return (
    <>
      <dl className="mbk-inspect-props mbk-reset">
        <SizeRow size={size} />
        {components === undefined ? null : (
          <SelectionRow label="Components" mark="data-selection-components">
            {components.instances === 0
              ? "None"
              : `${components.components} in ${count(components.instances, "instance")}`}
          </SelectionRow>
        )}
      </dl>
      {size === undefined ? null : (
        <BoxModel sizes={{ ...NO_PADDING, ...size }} />
      )}
      {selection.source === undefined ? null : (
        <SourceLine glyph="document" path={selection.source} />
      )}
    </>
  );
}
