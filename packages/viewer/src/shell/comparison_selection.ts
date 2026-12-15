/** Pure selection of the frames and pane documents that one comparison shows. */

import { currentDocumentPath } from "@mokly/model";

import { snapshotViewPath, viewRoute } from "../navigation/routes.js";
import { keepsComponentRecord, viewAxesKey } from "../review/shared_impact.js";
import type { ComparedEntry, ReviewView } from "../review/types.js";

import type {
  ComparisonDocument,
  ComparisonRowDocuments,
} from "./comparison_documents.js";
import type { LoadedComparison } from "./comparison_request.js";
import type { ComparisonGenerations } from "./comparison_row_snapshot.js";
import { framePath } from "./stage_sources.js";
import { isStyleOnlyView } from "./workspace_style_evidence.js";

/** Resolve a derived snapshot path beneath its comparison's generation. */
function snapshotUrl(
  base: string,
  side: "after" | "before",
  id: string,
  view: ReviewView,
): string {
  const source = snapshotViewPath(side, id, view.viewport, view.colorScheme);
  return new URL(source.split("/").map(encodeURIComponent).join("/"), base)
    .href;
}

/** A frame of the canvas that may compare: its key, its row's entry and its view's axes. */
export interface ComparedFramePlan {
  /** The row whose view the frame shows: a screen, or a row of a variant set. */
  entry: { path: string };
  key: string;
  scheme: "dark" | "light";
  viewport: "desktop" | "mobile";
}

/** What a compared row brings: its comparison facts and the views that use a changed component. */
export interface ComparedRow {
  compared: ComparedEntry;
  /** The axes keys of the row's views whose usage holds a changed component. */
  usingChanged: ReadonlySet<string>;
}

/** One frame of the canvas that compares its row's view. */
export interface ComparedFrame {
  /**
   * The view is unchanged, yet changed components affect it: it keeps a
   * component-owned record, or its usage holds a changed component that the
   * entry detail names.
   */
  componentsOnly: boolean;
  /** The document of each side that the view has. */
  documents: { after?: ComparisonDocument; before?: ComparisonDocument };
  /** The row's entry id, which names the generation of its documents. */
  entry: string;
  /** The frame's key among its section's frames. */
  key: string;
  /** Whether the frame shows its viewport's Light view, as its row has no Dark view of it. */
  lightOnly: boolean;
  /** Whether the view's change is only in the styles that its entry uses. */
  styleOnly: boolean;
  view: ReviewView;
}

/** A row's view of a frame's viewport and scheme, or its Light view for a missing Dark view. */
function frameView(
  entry: ComparedEntry,
  frame: ComparedFramePlan,
): { lightOnly: boolean; view: ReviewView } | undefined {
  const of = (scheme: "dark" | "light") =>
    entry.views.find(
      (view) => view.viewport === frame.viewport && view.colorScheme === scheme,
    );
  const own = of(frame.scheme);
  if (own) return { lightOnly: false, view: own };
  const light = frame.scheme === "dark" ? of("light") : undefined;
  return light ? { lightOnly: true, view: light } : undefined;
}

/** The document address of each side that a view has. */
function viewDocuments(
  loaded: LoadedComparison,
  compared: ComparedEntry,
  view: ReviewView,
  pinnedBaseUrl: string | URL | undefined,
): ComparedFrame["documents"] {
  const documents: ComparedFrame["documents"] = {};
  if (view.state !== "added")
    documents.before = {
      address: snapshotUrl(
        loaded.url,
        "before",
        compared.basePath ?? compared.path,
        view,
      ),
    };
  if (view.state === "removed") return documents;
  if (pinnedBaseUrl === undefined) {
    documents.after = {
      address: snapshotUrl(loaded.url, "after", compared.path, view),
    };
  } else {
    const route = viewRoute(compared.path, view.viewport, view.colorScheme);
    const current = new URL(
      framePath(currentDocumentPath(route)),
      pinnedBaseUrl,
    ).href;
    documents.after = { address: current };
    if (
      documents.before &&
      view.sameDocument === true &&
      compared.basePath === compared.path
    )
      documents.before.source = current;
  }
  return documents;
}

/**
 * The frames that compare, in the frames' order: each frame whose row has a
 * generation and a ready view of the frame's viewport and scheme compares
 * that view. Each row finds its generation by its entry id. In pinned
 * delivery the after document comes from the source origin of `pinnedBaseUrl`.
 * A row whose request failed compares with no documents, so the canvas draws
 * the row's failure on its frames.
 */
export function comparedFrames(
  frames: readonly ComparedFramePlan[],
  generations: ComparisonGenerations,
  rows: (entry: string) => ComparedRow | undefined,
  pinnedBaseUrl?: string | URL,
): ComparedFrame[] {
  return frames.flatMap((frame): ComparedFrame[] => {
    const id = frame.entry.path;
    const failed = generations.failures?.has(id) === true;
    const loaded = failed ? undefined : generations.get(id);
    const row = loaded || failed ? rows(id) : undefined;
    const shown = row ? frameView(row.compared, frame) : undefined;
    if (!row || !shown) return [];
    const { compared } = row;
    const { view } = shown;
    return [
      {
        componentsOnly:
          view.state === "unchanged" &&
          (keepsComponentRecord(view) ||
            row.usingChanged.has(viewAxesKey(view))),
        documents: loaded
          ? viewDocuments(loaded, compared, view, pinnedBaseUrl)
          : {},
        entry: id,
        key: frame.key,
        lightOnly: shown.lightOnly,
        styleOnly: isStyleOnlyView(view, compared.reasons),
        view,
      },
    ];
  });
}

/** The documents of the compared frames, by row, in the frames' order. */
export function comparedRowDocuments(
  frames: readonly Pick<ComparedFrame, "documents" | "entry">[],
): ComparisonRowDocuments[] {
  const rows = new Map<string, Map<string, ComparisonDocument>>();
  for (const { documents, entry } of frames) {
    const row = rows.get(entry) ?? new Map<string, ComparisonDocument>();
    for (const document of [documents.before, documents.after])
      if (document) row.set(document.address, document);
    rows.set(entry, row);
  }
  return [...rows].map(([entry, row]) => ({
    documents: [...row.values()],
    entry,
  }));
}
