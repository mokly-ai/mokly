import type { PostcssFailure } from "../generated/sidecar/PostcssFailure.js";
import type { RemoteCode } from "../generated/sidecar/RemoteCode.js";
import type { RemoteError } from "../generated/sidecar/RemoteError.js";

import { thrownText } from "./diagnostic-text.js";

export class SidecarError extends Error {
  /** The files whose change can repair the failure. */
  lookups?: RemoteError["lookups"];
  /** The folders that the plugins of a failed PostCSS run reported. */
  folders?: RemoteError["folders"];
  /** The files that changed during a failed Vite request, with their last states. */
  changedLayouts?: RemoteError["changedLayouts"];
  /** The repository files that Node loaded for a failed render of a base. */
  repositoryLoads?: RemoteError["repositoryLoads"];

  constructor(
    readonly code: RemoteCode,
    message: string,
    readonly postcss?: PostcssFailure,
  ) {
    super(message);
  }
}

export function detail(error: unknown): string {
  return thrownText(error, (error) => error instanceof Error);
}

export function protocol(message: string): never {
  throw new SidecarError("sidecar-protocol", message);
}

/** Handles split at the final separator because a module path can contain #. */
export function handleLocation(handle: string): string {
  const separator = handle.lastIndexOf("#");
  return separator < 0
    ? handle
    : `${handle.slice(0, separator)} export ${handle.slice(separator + 1)}`;
}
