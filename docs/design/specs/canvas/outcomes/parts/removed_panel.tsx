import { MetaRow } from "../../../parts/metadata_row.js";
import { TagChips } from "../../../parts/tag_filter.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import {
  InspectVariants,
  type InspectVariant,
} from "../../parts/inspect_variants.js";

import type { RemovedRecord } from "./removed_entries.js";

/**
 * The Details rows of a removed entry's base-commit record after its path
 * and source, as the shell's Details show them: the folders that held the
 * entry, which stand for its breadcrumbs, and its tags, which a removed
 * entry offers as pictures.
 */
function RemovedRows({ record }: { record: RemovedRecord }) {
  return (
    <>
      <MetaRow name="location" label="Location">
        {record.location}
      </MetaRow>
      {record.tags?.length ? (
        <MetaRow name="tags" label="Tags">
          <TagChips tags={record.tags} />
        </MetaRow>
      ) : null}
    </>
  );
}

/**
 * The head of a removed entry's Browse: its title, status and record. The
 * removed entry's detail comes with its previous version and carries the
 * description, so until it arrives the description's place holds its state.
 */
function RemovedHead({
  details,
  record,
}: {
  details?: PendingDetails | undefined;
  record: RemovedRecord;
}) {
  return (
    <InspectHead
      description={record.description}
      details={details}
      entry={record.entry}
      rows={<RemovedRows record={record} />}
      source={record.source}
    />
  );
}

/**
 * A removed page's or document's Browse, which holds its head alone, because
 * a removed document has no current version to compare.
 */
export function RemovedDocumentBrowse({
  details,
  record,
}: {
  /** The removed entry's detail while it loads or failed; it arrived by default. */
  details?: PendingDetails | undefined;
  record: RemovedRecord;
}) {
  return <RemovedHead details={details} record={record} />;
}

/**
 * A removed screen's Browse: its head, its variants, and the Frames filter
 * of its historical frames, whose Highlight components switch is
 * unavailable, because no current preview exists to inspect. A previous
 * version has no current bindings, props or usage, so its panel has no
 * Inspect tab, and no current version to compare, so its Browse has no
 * Changes section. A screen whose views are light only disables the Dark toggle,
 * which reads Light only. Until the removed entry's detail arrives, the head
 * holds its state in place of the description.
 */
export function RemovedScreenBrowse({
  details,
  frames,
  record,
  variants = [{ label: record.entry.title, current: true }],
}: {
  /** The removed entry's detail while it loads or failed; it arrived by default. */
  details?: PendingDetails | undefined;
  /** The count of the shown frames, and the view without a dark render. */
  frames: { count: number; lightOnly: boolean };
  record: RemovedRecord;
  variants?: readonly InspectVariant[];
}) {
  return (
    <>
      <RemovedHead details={details} record={record} />
      <InspectVariants variants={variants} />
      <InspectFrames
        count={frames.count}
        filter={{
          viewports: true,
          mobile: true,
          desktop: true,
          light: true,
          dark: !frames.lightOnly,
          lightOnly: frames.lightOnly,
          highlight: false,
          unavailable: "removed",
        }}
      />
    </>
  );
}
