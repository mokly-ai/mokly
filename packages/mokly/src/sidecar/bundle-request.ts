import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundleRequest } from "../generated/sidecar/BundleRequest.js";

/** The keys that only one of `A` and `B` has. */
type KeyDifference<A, B> =
  Exclude<keyof A, keyof B> | Exclude<keyof B, keyof A>;

/**
 * Split a `bundle` request into its bundle settings and its request-only
 * values. Only the settings reach the reuse check, the compile, the identity,
 * and the restore, so no request-only value changes which generation answers
 * the request. An omitted `capture` selects `full`.
 */
export function splitBundleRequest(request: BundleRequest) {
  const {
    capture = "full",
    plan,
    preparation,
    endService = false,
    expectedWrites,
    mainFolders,
    ...settings
  } = request;
  return {
    params: exactSettings(settings),
    capture,
    plan,
    preparation,
    endService,
    expectedWrites,
    mainFolders,
  };
}

/**
 * The settings of a request as `BundleParams`. The call compiles only when the
 * settings have exactly the keys of `BundleParams`: a request-only value that
 * the split keeps, or a setting that it drops, fails the type check and names
 * the key. A plain `BundleParams` annotation would accept an extra key.
 */
function exactSettings<T extends BundleParams>(
  settings: [KeyDifference<T, BundleParams>] extends [never]
    ? T
    : T & { readonly keysThatDiffer: KeyDifference<T, BundleParams> },
): BundleParams {
  return settings;
}
