import { useEffect, useMemo, useState } from "react";

import type {
  CatalogueReadModel,
  DetailSource,
  ViewerLiveTransport,
} from "@mokly/viewer";

import {
  catalogueArtifactOrigin,
  detailSource,
  readIndex,
} from "./catalogue-source.web";
import type { CatalogueTransport } from "./catalogue-source.web";

/** The live screens whose catalogue the host reads beside the package. */
export interface LiveCatalogueRequest {
  origin: string;
  transport: ViewerLiveTransport;
}

/** The index and the details of live screens, as the comments and presence read them. */
export interface LiveCatalogue {
  index: CatalogueReadModel;
  detail: DetailSource;
}

/**
 * Carry the host's own reads of live screens through the live transport,
 * which sends the session host's cookie and renews it after a 401.
 */
function liveReads(
  transport: ViewerLiveTransport,
  kind: "index" | "detail",
): CatalogueTransport {
  return (url, init) =>
    transport({
      url,
      kind,
      signal: init.signal ?? new AbortController().signal,
    });
}

/**
 * The index of the live screens that the stage shows, and the reader of their
 * entry details. The package reads its own copy for its stage; the host reads
 * this one for the entries that comments and presence name, as it reads the
 * index of a publication. A failed read leaves none, so the comments list
 * each thread by its path alone until the next live origin.
 */
export function useLiveCatalogue(
  request: LiveCatalogueRequest | undefined,
): LiveCatalogue | undefined {
  const origin = request?.origin;
  const transport = request?.transport;
  const [read, setRead] = useState<{
    origin: string;
    index: CatalogueReadModel;
  }>();
  useEffect(() => {
    if (origin === undefined || transport === undefined) return;
    let current = true;
    const root = catalogueArtifactOrigin(origin);
    readIndex(root, true, liveReads(transport, "index")).then(
      (index) => {
        if (current) setRead({ origin, index });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [origin, transport]);
  return useMemo(() => {
    if (read === undefined || read.origin !== origin || !transport)
      return undefined;
    const detail = detailSource({
      root: catalogueArtifactOrigin(read.origin),
      credentialed: true,
      index: read.index,
      renew: () => Promise.resolve(),
      transport: liveReads(transport, "detail"),
    });
    return { index: read.index, detail };
  }, [read, origin, transport]);
}
