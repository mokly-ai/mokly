import { useCallback, useState } from "react";

import type { ViewerError } from "@mokly/viewer";

import type { HostState } from "../../../../desktop/src/local-bridge";
import { catalogueArtifactOrigin } from "../../viewer/catalogue-source.web";
import type { ViewerHostProps } from "../../viewer/host";
import { PlaceholderViewer } from "../../viewer/placeholder";
import { ViewerHost } from "../../viewer/published";
import { VersionFailure } from "../../viewer/version-failure";

export type LocalViewerProps = Pick<
  ViewerHostProps,
  "selection" | "theme" | "onSelectionChange"
>;

function serveOrigin(host: HostState): string | undefined {
  if (host.state !== "running" || host.serve.state !== "ready")
    return undefined;
  try {
    return catalogueArtifactOrigin(host.serve.url).origin;
  } catch {
    return undefined;
  }
}

export function LocalStage({
  host,
  viewer,
}: {
  host: HostState;
  viewer: LocalViewerProps;
}) {
  const origin = serveOrigin(host);
  const [lastOrigin, setLastOrigin] = useState(origin);
  // A stop hides the stage. Only a different ready origin clears its failure.
  if (origin !== undefined && origin !== lastOrigin) setLastOrigin(origin);
  return <LocalSource key={lastOrigin} origin={origin} viewer={viewer} />;
}

function LocalSource({
  origin,
  viewer,
}: {
  origin: string | undefined;
  viewer: LocalViewerProps;
}) {
  const [failure, setFailure] = useState<ViewerError>();
  const onError = useCallback((error: ViewerError) => {
    if (error.code === "version") setFailure((current) => current ?? error);
  }, []);

  if (origin === undefined)
    return <PlaceholderViewer {...viewer} status="loading" />;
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
