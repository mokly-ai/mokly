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
  /** The size of the recorded places. */
  bytes: number;
}

const requests = new WeakMap<ModulePaths, Suppliers>();

/** A finished lookup of a package import. */
export interface SuppliedImport {
  readonly target: string;
  /** The folders from which the search went up through `node_modules`, in order. */
  readonly folders: readonly string[];
  /** The real path of the file that the lookup gave. */
  readonly selected: string;
  readonly order: LookupOrder;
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
  let request = requests.get(paths);
  if (!request) {
    request = { imports: new MissingImports(paths), bytes: 0 };
    requests.set(paths, request);
  }
  try {
    for (const file of betterPlaces(paths, request.imports, supplied)) {
      if (!paths.lookups.vacancies.has(file))
        request.bytes += Buffer.byteLength(file);
      if (request.bytes > PLACES_LIMIT) return;
      paths.lookups.vacancy(file);
    }
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
  }
}

function betterPlaces(
  paths: ModulePaths,
  imports: MissingImports,
  { target, folders, selected, order, since }: SuppliedImport,
): readonly string[] {
  const name = namedPackage(target);
  if (!name) return [];
  const { remapped } = paths.workspace;
  const supplies = (file: string) =>
    [file, realPath(file) ?? file].some(
      (built) => built === selected || remapped.get(built) === selected,
    );
  const copies = [
    ...folders.flatMap((folder) => imports.ownPackage(name, folder) ?? []),
    ...packageDirectories(paths, name, ...folders),
  ];
  for (const copy of copies) {
    if (lookupPlace(paths, copy)?.missing !== false) continue;
    const better: string[] = [];
    let supplier = false;
    for (const files of imports.copyOrders(copy, target, order)) {
      const absent: string[] = [];
      for (const file of files) {
        const place = lookupPlace(paths, file);
        if (!place) continue;
        // A base can hold a file that the installation lacks.
        if (
          place.missing ? !existsSync(place.file) : cameSince(file, copy, since)
        )
          absent.push(place.file);
        else if (!place.missing && supplies(file)) {
          supplier = true;
          better.push(...absent);
          break;
        }
      }
    }
    if (supplier) return better;
  }
  return [];
}
