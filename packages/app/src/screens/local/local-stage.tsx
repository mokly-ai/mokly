import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import type { ViewerError } from "@mokly/viewer";

import type { HostState } from "../../../../desktop/src/local-bridge";
import { hostStage } from "../../local/host-view";
import type { HostStage } from "../../local/host-view";
import { catalogueArtifactOrigin } from "../../viewer/catalogue-source.web";
import type { ViewerHostProps } from "../../viewer/host";
import { HostStateCard } from "../../viewer/local/host-states";
import type { HostActions } from "../../viewer/local/host-states";
import { PlaceholderViewer } from "../../viewer/placeholder";
import { ViewerHost } from "../../viewer/published";
import { VersionFailure } from "../../viewer/version-failure";

export type LocalViewerProps = Pick<
  ViewerHostProps,
  "selection" | "theme" | "onSelectionChange" | "slots"
>;

/**
 * The origin of a ready stage's serve, or none. A serve URL that the viewer
 * cannot read gives none, so the stage draws its loading placeholder.
 */
function readyOrigin(stage: HostStage): string | undefined {
  if (stage.kind !== "ready") return undefined;
  try {
    return catalogueArtifactOrigin(stage.url).origin;
  } catch {
    return undefined;
  }
}

/**
 * The stage of a checkout: its live screens while the host's serve is ready,
 * else the card of the host's state under the bar, with its one way on.
 */
export function LocalStage({
  host,
  viewer,
  actions,
}: {
  host: HostState;
  viewer: LocalViewerProps;
  actions: HostActions;
}) {
  const stage = hostStage(host);
  const origin = readyOrigin(stage);
  const [lastOrigin, setLastOrigin] = useState(origin);
  // A stop hides the stage. Only a different ready origin clears its failure.
  if (origin !== undefined && origin !== lastOrigin) setLastOrigin(origin);
  const card =
    stage.kind === "ready" ? undefined : (
      <HostStateCard stage={stage} actions={actions} />
    );
  return (
    <LocalSource key={lastOrigin} origin={origin} card={card} viewer={viewer} />
  );
}

/**
 * The screens of one ready origin, which keeps its version failure while the
 * host stops and starts again, or the host's card while serve is not ready.
 */
function LocalSource({
  origin,
  card,
  viewer,
}: {
  origin: string | undefined;
  card: ReactNode;
  viewer: LocalViewerProps;
}) {
  const [failure, setFailure] = useState<ViewerError>();
  const onError = useCallback((error: ViewerError) => {
    if (error.code === "version") setFailure((current) => current ?? error);
  }, []);

  if (origin === undefined)
    return card === undefined ? (
      <PlaceholderViewer {...viewer} status="loading" />
    ) : (
      <PlaceholderViewer {...viewer} status="unavailable" stageMessage={card} />
    );
  if (failure)
    return (
      <PlaceholderViewer
        {...viewer}
        status="unavailable"
        stageMessage={
          <VersionFailure
            details={failure.details}
            onReload={() => window.location.reload()}
          />
        }
      />
    );
  return (
    <ViewerHost
      {...viewer}
      status="ready"
      catalogue={{ kind: "local", origin, onError }}
    />
  );
}
