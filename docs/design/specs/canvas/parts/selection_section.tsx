import type { ReactNode } from "react";

import { mockLink } from "@mokly/mokly";

import { IconTabs } from "../../../../../packages/ui/src/icon-tabs/icon-tabs.js";
import {
  selectionTabs,
  type SelectionTab,
} from "../../../../../packages/ui/src/inspect-selection/inspect-selection.js";

import type { CanvasDestination } from "./destinations.js";

export type { SelectionTab };

/** What an artboard depicts of the section's tabs. */
export interface SelectionTabsState {
  /** The shown tab; Detail by default. */
  tab?: SelectionTab | undefined;
  /** The artboard that shows the same selection on the other tab, if any. */
  otherTab?: CanvasDestination | undefined;
}

/** The class of the Selection section, which the details may open scrolled to. */
function sectionClass(initial: boolean | undefined): string {
  return initial ? "cv-sec cv-initial" : "cv-sec";
}

/**
 * The Selection section with something selected: the strip with the shipped
 * Detail and Props icon tabs and the label of the selection's frame, then the
 * chip that names the selection, over the body of the shown tab. The tab that is not shown opens the artboard
 * that shows it, where one exists, or is a picture of itself. A selection
 * without props turns Props off.
 */
export function SelectionSection({
  chip,
  detail,
  frame,
  initial,
  note,
  otherTab,
  props,
  tab = "detail",
}: SelectionTabsState & {
  chip: ReactNode;
  /** The body of Detail. */
  detail: ReactNode;
  /** The label of the frame that holds the selection. */
  frame: string;
  /** The details open scrolled to the section. */
  initial?: boolean | undefined;
  /** The line under the head, in either tab. */
  note?: ReactNode;
  /** The body of Props, or none for a selection without props. */
  props?: ReactNode;
}) {
  const tabs = selectionTabs(props !== undefined).map((item) =>
    otherTab === undefined || item.id === tab
      ? item
      : { ...item, href: mockLink(otherTab) },
  );
  return (
    <section aria-label="Selection" className={sectionClass(initial)}>
      <div className="cv-strip">
        <IconTabs
          interactive={false}
          label="Selection"
          panelId={(name) => `selection-${name}`}
          selected={tab}
          tabId={(name) => `selection-${name}-tab`}
          tabs={tabs}
        />
        <span className="cv-sec-count">{frame}</span>
      </div>
      <h3 className="cv-sec-head">{chip}</h3>
      {note}
      <div className="cv-tab-body" data-cv-tab-body={tab}>
        {tab === "props" ? props : detail}
      </div>
    </section>
  );
}
