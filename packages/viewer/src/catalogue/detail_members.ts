/** Give each member of a detail file its decoded entry, with the head it owns. */

import type {
  CatalogueUsage,
  DetailFileUsage,
  DetailFileView,
  DetailView,
  EntryDetail,
  EntryDetailV5,
} from "@mokly/model";

/** Decode the usage of one view. */
type DecodeUsage = (usage: DetailFileUsage) => CatalogueUsage;

/** The members in file order, each view's usage from `decodeUsage`. */
export function decodeMembers(
  file: EntryDetailV5,
  decodeUsage: DecodeUsage,
): EntryDetail[] {
  const { schemaVersion, identity, detailId, kind } = file;
  const { propSchema, controls, controlOrder, usedBy, affected } = file;
  const schema = {
    ...(propSchema === undefined ? {} : { propSchema }),
    ...(controls === undefined ? {} : { controls }),
    ...(controlOrder === undefined ? {} : { controlOrder }),
  };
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
      documentKey,
      documentKeys,
      resourceEvidence,
      workspace,
    } = member;
    const ownsHead = kind === "screen" || (kind === "component" && at === 0);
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
      views: views.map((view) => decodeView(view, decodeUsage)),
      ...(props === undefined ? {} : { props }),
      ...(ownsHead ? schema : {}),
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
  };
}
