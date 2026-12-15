import type { CatalogueReadEnvironment } from "../catalogue/catalogue_response.js";
import {
  elementMapPath,
  renderElementMapPath,
} from "../catalogue/delivery_paths.js";
import {
  fetchElementMap,
  type ElementMapFetchResult,
} from "../catalogue/element_map_fetch.js";

export type FrameElementMapIdentity =
  | { kind: "document"; documentKey: string }
  | { kind: "render"; renderId: string };

export interface FrameElementReads {
  environment: CatalogueReadEnvironment;
  credentials: "omit" | "same-origin";
}

interface MapRead {
  controller: AbortController;
  keptFailure: boolean;
  result: Promise<ElementMapFetchResult>;
}

/** Share map reads across mounts of the same saved view or control render. */
export class FrameElementMapCache {
  private readonly reads = new Map<string, MapRead>();

  constructor(private readonly options: FrameElementReads) {}

  read(identity: FrameElementMapIdentity): Promise<ElementMapFetchResult> {
    const path =
      identity.kind === "document"
        ? elementMapPath(identity.documentKey)
        : renderElementMapPath(identity.renderId);
    const held = this.reads.get(path);
    if (held) return held.result;

    const { credentials, environment } = this.options;
    const controller = new AbortController();
    const url = new URL(`/${path}`, environment.baseUrl);
    const read: MapRead = {
      controller,
      keptFailure: false,
      result: fetchElementMap(url, controller.signal, credentials, environment)
        .catch(() => ({ kind: "retry" }) as const)
        .then((result) => {
          read.keptFailure =
            result.kind === "invalid" || result.kind === "missing";
          if (result.kind === "retry" && this.reads.get(path) === read)
            this.reads.delete(path);
          return result;
        }),
    };
    this.reads.set(path, read);
    return read.result;
  }

  releasePreview(renderId: string): void {
    const path = renderElementMapPath(renderId);
    const read = this.reads.get(path);
    if (!read || read.keptFailure) return;
    this.reads.delete(path);
    read.controller.abort();
  }

  clear(): void {
    const reads = [...this.reads.values()];
    this.reads.clear();
    for (const read of reads) read.controller.abort();
  }
}
