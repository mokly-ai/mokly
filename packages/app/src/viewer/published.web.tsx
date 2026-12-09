import { useCallback, useContext, useMemo, useRef, useState } from "react";

import {
  MoklyViewer,
  postMessageAdapter,
  serveLiveSource,
} from "@mokly/viewer";
import type { ViewerError, ViewerSlots as PackageSlots } from "@mokly/viewer";

import { viewerHostProps } from "../layout/drag-covers";

import { packageSlots } from "./bar";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
  liveDetailSource,
} from "./catalogue-source.web";
import type { ViewerHostProps } from "./host";
import { fromPackageSelection, toPackageSelection } from "./package-selection";
import { PlaceholderViewer } from "./placeholder";
import { CatalogueSourceContext } from "./source-context";
import { AccessBlocked } from "./stage";

function comparisonOverlay(
  catalogueOrigin: string,
): PackageSlots["stageOverlay"] {
  return {
    content: (
      <div className="fo-viewer-overlay fo-stage-canvas">
        <AccessBlocked catalogueUrl={catalogueOrigin} />
      </div>
    ),
    pointerEvents: "auto",
  };
}

function comparisonKey(
  catalogueOrigin: string | undefined,
  selection: ViewerHostProps["selection"],
): string {
  return JSON.stringify([
    catalogueOrigin,
    selection.screen ?? null,
    selection.snapshotId ?? null,
    selection.view,
    selection.viewport,
    selection.scheme,
    selection.search,
    selection.tags,
  ]);
}

/**
 * Mount the viewer with the source the stage has opened.
 *
 * A publication uses the host's index and detail reader. Live screens use
 * the session host's URLs and Serve source. The adapter follows the origin.
 * The stage receives version errors from both sources. A private publication
 * comparison error still offers the catalogue in its own tab.
 */
export function ViewerHost(props: ViewerHostProps) {
  const {
    catalogue,
    selection,
    onSelectionChange,
    theme,
    status,
    slots,
    holdReady = false,
  } = props;
  const fallback = useRef({ status, stageMessage: props.stageMessage });
  const sources = useContext(CatalogueSourceContext);
  if (status !== "ready") {
    fallback.current = { status, stageMessage: props.stageMessage };
  }
  const source =
    catalogue?.kind === "publication" ? catalogue.source : undefined;
  const live = catalogue?.kind === "live" ? catalogue : undefined;
  const origin = live?.origin ?? source?.origin;
  const selectedComparison = useMemo(
    () => comparisonKey(source?.origin, selection),
    [source, selection],
  );
  const [blockedComparison, setBlockedComparison] = useState<string>();
  const root = useMemo(
    () => (origin === undefined ? undefined : catalogueArtifactOrigin(origin)),
    [origin],
  );
  const isLive = live !== undefined;
  const liveSources = useMemo(
    () =>
      root && isLive
        ? {
            index: catalogueIndexUrl(root),
            credentials: "include" as const,
            live: serveLiveSource({ origin: root.origin }),
            detail: liveDetailSource(root),
          }
        : undefined,
    [root, isLive],
  );
  const frameOrigin = root?.origin;
  const frameAdapter = useMemo(
    () =>
      frameOrigin === undefined
        ? undefined
        : postMessageAdapter({ frameOrigin }),
    [frameOrigin],
  );
  const packaged = useMemo(() => toPackageSelection(selection), [selection]);
  const change = useCallback(
    (next: Parameters<typeof fromPackageSelection>[0]) => {
      setBlockedComparison(undefined);
      onSelectionChange?.(fromPackageSelection(next));
    },
    [onSelectionChange],
  );
  const onLiveError = live?.onError;
  const error = useCallback(
    (reported: ViewerError) => {
      onLiveError?.(reported);
      if (source === undefined) return;
      sources?.report(source, reported);
      if (source.credentialed && reported.code === "comparison") {
        setBlockedComparison(selectedComparison);
      }
    },
    [onLiveError, source, sources, selectedComparison],
  );

  const sourceProps =
    root && catalogue?.kind === "publication"
      ? { index: catalogue.index, baseUrl: root, detail: catalogue.detail }
      : liveSources;
  if (status !== "ready" || !sourceProps || !frameAdapter) {
    return <PlaceholderViewer {...props} />;
  }
  if (holdReady) {
    return (
      <PlaceholderViewer
        {...props}
        status={fallback.current.status}
        stageMessage={fallback.current.stageMessage}
      />
    );
  }

  const composed = packageSlots(slots);
  const comparisonBlocked = source && blockedComparison === selectedComparison;
  const packageChrome: PackageSlots = comparisonBlocked
    ? {
        ...composed,
        stageOverlay: comparisonOverlay(source.origin),
      }
    : { ...composed };
  // The wrapper's mark lets the Mac window's drag check find what the package
  // draws, with no package selector.
  return (
    <div className="fo-published-viewer" {...viewerHostProps}>
      <MoklyViewer
        key={live && `${live.origin}:${live.mountKey}`}
        {...sourceProps}
        frameAdapter={frameAdapter}
        theme={theme}
        selection={packaged}
        onSelectionChange={change}
        onError={error}
        slots={packageChrome}
      />
    </div>
  );
}
