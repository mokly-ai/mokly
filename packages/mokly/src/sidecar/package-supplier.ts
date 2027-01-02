import { lookupPlace } from "./lookup-places.js";
import { MissingImports } from "./missing-imports.js";
import type { LookupOrder } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import {
  cameSince,
  copyPlace,
  realPath,
  recordPassedFile,
} from "./package-copies.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { namedPackage } from "./specifier.js";

/** A record of more bytes of places could take the reply past its limit. */
const PLACES_LIMIT = 4 * 1024 * 1024;

/** What one request keeps for the copies that supply its imports. */
interface Suppliers {
  /** The manifests have a read limit, which the passed copies do not share. */
  readonly imports: MissingImports;
  /** The state of each copy for an import, which the lookups share. */
  readonly copies: Map<string, SearchedCopy>;
  /** The size of the recorded places. */
  bytes: number;
}

interface SearchedCopy {
  /** The start of the lookup for which the copy was read. */
  readonly since: bigint;
  /** The files before the selected one, or nothing when it came from elsewhere. */
  readonly better: BetterPlaces | undefined;
}

interface BetterPlaces {
  readonly absent: readonly string[];
  readonly hidden: readonly string[];
  readonly present: readonly string[];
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
  const { target, folders, selected, orderKey, since } = supplied;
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
      const key = [copy, target, selected, orderKey].join("\0");
      let searched = request.copies.get(key);
      // A file that came between two starts is absent only for the earlier one.
      if (!searched || since < searched.since) {
        const better = betterPlaces(paths, request.imports, copy, supplied);
        request.copies.set(key, (searched = { since, better }));
      }
      if (!searched.better) continue;
      // Each module of Vite keeps the places of its own lookups.
      for (const file of searched.better.absent) {
        if (!paths.lookups.vacancies.has(file))
          request.bytes += Buffer.byteLength(file);
        if (request.bytes > PLACES_LIMIT) return;
        paths.lookups.vacancy(file);
      }
      for (const file of searched.better.hidden) paths.lookups.limit(file);
      for (const file of searched.better.present) recordPassedFile(paths, file);
      return;
    }
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
  }
}

/** The files before the selected one, or nothing when `copy` did not supply it. */
function betterPlaces(
  paths: ModulePaths,
  imports: MissingImports,
  copy: string,
  { target, selected, order, since }: SuppliedImport,
): BetterPlaces | undefined {
  const folder = lookupPlace(paths, copy);
  if (folder?.missing !== false) return;
  const kept = inside(folder.file, selected) ? selected : folder.file;
  const { remapped } = paths.workspace;
  const supplies = (file: string) =>
    [file, realPath(file) ?? file].some(
      (built) => built === selected || remapped.get(built) === selected,
    );
  const better = {
    absent: [] as string[],
    hidden: [] as string[],
    present: [] as string[],
  };
  let supplier = false;
  for (const files of imports.copyOrders(copy, target, order)) {
    const tried = {
      absent: [] as string[],
      hidden: [] as string[],
      present: [] as string[],
    };
    for (const file of files) {
      const place = copyPlace(paths, file, kept);
      if (!place || place.state === "installed") continue;
      // The selected file can also be newer than the start of the lookup.
      if (place.state === "present" && supplies(file)) {
        supplier = true;
        for (const state of ["absent", "hidden", "present"] as const)
          better[state].push(...tried[state]);
        break;
      }
      if (place.state !== "present") tried[place.state].push(place.file);
      else if (cameSince(file, copy, since)) tried.absent.push(place.file);
      else tried.present.push(file);
    }
  }
  return supplier ? better : undefined;
}
