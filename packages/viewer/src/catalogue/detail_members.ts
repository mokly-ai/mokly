/**
 * Give each member of a detail file its decoded entry, with the head it owns,
 * or a component variant's own controls.
 */

import type {
  CatalogueUsage,
  DetailFileUsage,
  DetailFileView,
  DetailView,
  EntryDetail,
  EntryDetailV6,
} from "@mokly/model";

import { memberControls } from "./member_controls.js";

/** Decode the usage of one view. */
type DecodeUsage = (usage: DetailFileUsage) => CatalogueUsage;

/** The members in file order, each view's usage from `decodeUsage`. */
export function decodeMembers(
  file: EntryDetailV6,
  decodeUsage: DecodeUsage,
): EntryDetail[] {
  const { schemaVersion, identity, detailId, kind, usedBy, affected } = file;
  const current = "revision" in file;
  // A member that owns the head holds a copy of the fields that it uses.
  const schema = memberControls(file);
  const lists = {
    ...(usedBy === undefined ? {} : { usedBy }),
    ...(affected === undefined ? {} : { affected }),
  };
  return file.entries.map((member, at) => {
    const {
      path,
      details,
      reasons,
      before,
      views,
      props,
      controls,
      documentKey,
      documentKeys,
      resourceEvidence,
      workspace,
    } = member;
    const ownsHead = kind === "screen" || (kind === "component" && at === 0);
    // A component variant holds only its own controls. The shell model takes
    // its schema and control order from its parent with `memberControls`.
    const own =
      kind === "component" && at > 0 && controls !== undefined
        ? { controls }
        : {};
    return {
      schemaVersion,
      identity,
      detailId,
      ...("revision" in file ? { revision: file.revision } : {}),
      entry: {
        kind,
        path,
        ...("snapshotId" in file ? { snapshotId: file.snapshotId } : {}),
      },
      details,
      ...(reasons === undefined ? {} : { reasons }),
      ...(before === undefined ? {} : { before }),
      views: views.map((view) => decodeView(view, decodeUsage, current)),
      ...(props === undefined ? {} : { props }),
      ...(ownsHead ? schema : own),
      ...(documentKey === undefined ? {} : { documentKey }),
      ...(documentKeys === undefined ? {} : { documentKeys }),
      ...(resourceEvidence === undefined ? {} : { resourceEvidence }),
      ...(workspace === undefined
        ? {}
        : {
            workspace: {
              comparisonEligible: workspace.comparisonEligible,
              relatedComponents: workspace.relatedComponents,
              inputChanges: workspace.inputChanges,
              ...(ownsHead ? lists : {}),
            },
          }),
    };
  });
}

function decodeView(
  view: DetailFileView,
  decodeUsage: DecodeUsage,
  current: boolean,
): DetailView {
  const {
    viewport,
    colorScheme,
    documentKey,
    usage,
    state,
    ignoredIds,
    resourceEvidence,
    sameDocument,
    live,
  } = view;
  return {
    viewport,
    colorScheme,
    documentKey,
    usage: decodeUsage(usage),
    ...(state === undefined ? {} : { state }),
    ...(ignoredIds === undefined ? {} : { ignoredIds }),
    ...(resourceEvidence === undefined ? {} : { resourceEvidence }),
    ...(sameDocument === undefined ? {} : { sameDocument }),
    ...(current && live === true ? { live } : {}),
  };
}
