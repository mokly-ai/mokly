import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { frameSizeTag } from "@mokly/ui/canvas-frame";
import { ChangeStatus } from "@mokly/ui/change-status";
import type { ChangeStatusValue } from "@mokly/ui/change-status";
import { ChangesSection, ComparisonDetails } from "@mokly/ui/changes-section";
import { CompareModes } from "@mokly/ui/compare-modes";
import { ComparisonEvidence } from "@mokly/ui/comparison-evidence";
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

/**
 * The Browse tab of the current screen, in the order of the viewer's
 * sections, with the facts that the fixture holds: the head with the title,
 * the status of the shown frames, and the path; the Variants list, which
 * holds the screen alone; and the Frames
 * section with its count and the Frames filter. The Highlight components
 * switch starts off. A changed screen has the Changes section below its head:
 * what the cloud draws first in it, such as its Mokly check, then the compare
 * modes at Current as pictures and the comparison details in their closed
 * fold. The fixture holds no source file, so the head has no Source row, and
 * no changed CSS file, so the fold has no count.
 */
export function PublishedBrowse({
  changesStart,
  status,
}: {
  /** What the cloud draws first in the Changes section. */
  changesStart?: ReactNode;
  status: ChangeStatusValue;
}) {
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
      {status === "Changed" ? (
        <ChangesSection
          details={
            <ComparisonDetails>
              <ComparisonEvidence
                mark="data-workspace-evidence"
                reasons={[
                  { key: "material", text: "Rendered content changed." },
                ]}
              />
            </ComparisonDetails>
          }
          modes={
            <CompareModes
              interactive={false}
              loaded={false}
              mode="current"
              together={false}
            />
          }
          slot={changesStart}
        />
      ) : null}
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
      <InspectSection count={screenFrames.length} label="Frames" name="frames">
        <FramesFilter
          descriptionId="mkc-frames-highlight"
          highlight={{ active: false, available: true }}
          onHighlight={staticNoop}
          onToggle={staticNoop}
          toggles={toggles}
        />
      </InspectSection>
    </InspectPanel>
  );
}
