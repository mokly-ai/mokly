import type { Viewport } from "@mokly/mokly";
import { frameSizeTag } from "@mokly/ui/canvas-frame";
import { ChangeStatus } from "@mokly/ui/change-status";
import type { ChangeStatusValue } from "@mokly/ui/change-status";
import { FramesFilter } from "@mokly/ui/frames-filter";
import type { FramesToggle } from "@mokly/ui/frames-filter";
import {
  InspectHead,
  InspectPanel,
  InspectSection,
  InspectVariants,
} from "@mokly/ui/inspect-panel";
import { MetadataPath, MetadataRow } from "@mokly/ui/metadata-row";

import { staticNoop } from "../../../components/static-controls";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { frameSizes, hasDark, screenFrames } from "./published-frames";

/** A viewport's frame size as its toggle's note, such as `390 × 844`. */
function sizeNote(viewport: Viewport): string {
  const { width, height } = frameSizes[viewport];
  return frameSizeTag(width, height);
}

/**
 * The Frames filter's toggles, in the viewer's order, each checked because
 * the drawing shows every frame. A screen without a dark view disables Dark,
 * which reads `Light only`. A checked toggle hides no view, so none carries
 * a change mark.
 */
const toggles: readonly FramesToggle[] = [
  { checked: true, name: "mobile", note: sizeNote("mobile") },
  { checked: true, name: "desktop", note: sizeNote("desktop") },
  { checked: true, name: "light" },
  hasDark
    ? { checked: true, name: "dark" }
    : { checked: false, disabled: true, name: "dark", note: "Light only" },
];

/** What a viewport toggle that hides a changed view says, as the viewer does. */
const hiddenViewportChange = "Other viewport changed";

/**
 * The toggles of a drawing whose address names a viewport: that viewport's
 * toggle alone is on, and the other carries the change mark where it hides
 * a changed view. The scheme toggles start on at every load, as without one.
 */
function addressedToggles(viewport: Viewport): FramesToggle[] {
  const toggle = (name: Viewport): FramesToggle =>
    name === viewport
      ? { checked: true, name, note: sizeNote(name) }
      : {
          checked: false,
          mark: {
            id: "mkc-frames-changed-" + name,
            marked: screenFrames.some(
              (frame) => frame.viewport === name && frame.changed,
            ),
            text: hiddenViewportChange,
          },
          name,
          note: sizeNote(name),
        };
  return [toggle("mobile"), toggle("desktop"), ...toggles.slice(2)];
}

/**
 * The Browse tab of the current screen, in the order of the viewer's
 * sections, with the facts that the fixture holds: the head with the title,
 * the status of the shown frames, and the path; the Variants list, which
 * holds the screen alone; and the Frames
 * section with its count and the Frames filter. The Highlight components
 * switch starts off. The fixture holds no source file or comparison
 * evidence, so the drawing draws neither of them. `viewport` is the
 * viewport that the drawing's address names, which the filter shows alone.
 */
export function PublishedBrowse({
  status,
  viewport,
}: {
  status: ChangeStatusValue;
  viewport?: Viewport | undefined;
}) {
  const shown =
    viewport === undefined
      ? screenFrames
      : screenFrames.filter((frame) => frame.viewport === viewport);
  return (
    <InspectPanel>
      <InspectHead
        status={<ChangeStatus mark="data-workspace-status" status={status} />}
        title={currentScreen.title}
      >
        <MetadataRow label="Path" mark="data-inspect-path">
          <MetadataPath
            segments={currentScreen.path.split("/").map((text) => ({ text }))}
          />
        </MetadataRow>
      </InspectHead>
      <InspectVariants
        variants={[
          {
            current: true,
            key: currentScreen.path,
            label: currentScreen.title,
            path: currentScreen.path,
          },
        ]}
      />
      <InspectSection count={shown.length} label="Frames" name="frames">
        <FramesFilter
          descriptionId="mkc-frames-highlight"
          highlight={{ active: false, available: true }}
          onHighlight={staticNoop}
          onToggle={staticNoop}
          toggles={
            viewport === undefined ? toggles : addressedToggles(viewport)
          }
        />
      </InspectSection>
    </InspectPanel>
  );
}
