import { existsSync } from "node:fs";

import { lookupPlace } from "./lookup-places.js";
import { MissingImports } from "./missing-imports.js";
import type { LookupOrder } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { cameSince, realPath } from "./package-copies.js";
import { packageDirectories } from "./package-lookup.js";
import { namedPackage } from "./specifier.js";

/** A record of more bytes of places could take the reply past its limit. */
const PLACES_LIMIT = 4 * 1024 * 1024;

/** What one request keeps for the copies that supply its imports. */
interface Suppliers {
  /** The manifests have a read limit, which the passed copies do not share. */
  readonly imports: MissingImports;
  /** Whether a copy supplied an import, for the lookups that share its record. */
  readonly copies: Map<string, boolean>;
  /** The size of the recorded places. */
  bytes: number;
}

const requests = new WeakMap<ModulePaths, Suppliers>();

function suppliers(paths: ModulePaths): Suppliers {
  let request = requests.get(paths);
  if (!request) {
    const imports = new MissingImports(paths);
    request = { imports, copies: new Map(), bytes: 0 };
    requests.set(paths, request);
  }
  return request;
}

/** A finished lookup of a package import. */
export interface SuppliedImport {
  readonly target: string;
  /** The folders from which the search went up through `node_modules`, in order. */
  readonly folders: readonly string[];
  /** The real path of the file that the lookup gave. */
  readonly selected: string;
  readonly order: LookupOrder;
  /** Equal for two lookups with the same order. */
  readonly orderKey: string;
  /** A time before the lookup. */
  readonly since: bigint;
}

/**
 * Record each absent file that wins the next lookup in the package copy that
 * supplied the selected file: the files that the compiler tries before it. A
 * file that came since the lookup counts as absent. A file that the order does
 * not hold, such as the choice of a plugin, records nothing.
 */
export function recordSupplyingCopy(
  paths: ModulePaths,
  supplied: SuppliedImport,
): void {
  const request = suppliers(paths);
  const { target, folders, selected, orderKey } = supplied;
  const name = namedPackage(target);
  if (!name) return;
  try {
    const copies = [
      ...folders.flatMap(
        (folder) => request.imports.ownPackage(name, folder) ?? [],
      ),
      ...packageDirectories(paths, name, ...folders),
    ];
    for (const copy of copies) {
      const key = JSON.stringify([copy, target, selected, orderKey]);
      let supplies = request.copies.get(key);
      if (supplies === undefined) {
        const better = betterPlaces(paths, request.imports, copy, supplied);
        supplies = better !== undefined;
        request.copies.set(key, supplies);
        for (const file of better ?? []) {
          if (!paths.lookups.vacancies.has(file))
            request.bytes += Buffer.byteLength(file);
          if (request.bytes > PLACES_LIMIT) return;
          paths.lookups.vacancy(file);
        }
      }
      if (supplies) return;
    }
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
  }
}

/** The absent files before the selected one, or nothing when `copy` did not supply it. */
function betterPlaces(
  paths: ModulePaths,
  imports: MissingImports,
  copy: string,
  { target, selected, order, since }: SuppliedImport,
): readonly string[] | undefined {
  if (lookupPlace(paths, copy)?.missing !== false) return;
  const { remapped } = paths.workspace;
  const supplies = (file: string) =>
    [file, realPath(file) ?? file].some(
      (built) => built === selected || remapped.get(built) === selected,
    );
  const better: string[] = [];
  let supplier = false;
  for (const files of imports.copyOrders(copy, target, order)) {
    const absent: string[] = [];
    for (const file of files) {
      const place = lookupPlace(paths, file);
      if (!place) continue;
      // The selected file can also be newer than the start of the lookup.
      if (!place.missing && supplies(file)) {
        supplier = true;
        better.push(...absent);
        break;
      }
      // A base can hold a file that the installation lacks.
      if (
        place.missing ? !existsSync(place.file) : cameSince(file, copy, since)
      )
        absent.push(place.file);
    }
  }
  return supplier ? better : undefined;
}
