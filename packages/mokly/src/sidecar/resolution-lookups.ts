import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";

import type { LayoutFact, LayoutFacts } from "./layout-facts.js";
import type { OpenLookup } from "./lookup-winners.js";

/** The sorted names in a directory. */
export interface DirectoryEntries {
  readonly files: readonly string[];
  readonly folders: readonly string[];
}

const active = new AsyncLocalStorage<readonly LookupRecord[]>();

/**
 * The paths that module lookups probed. A request has one record. A setup and
 * each module that Vite keeps have their own, because a later request can use
 * their results without a new lookup.
 */
export class LookupRecord {
  readonly files = new Set<string>();
  readonly directories = new Set<string>();
  /**
   * The entries of a real lookup directory before the first lookup of the
   * request in it. A name that appears later can win the next lookup.
   */
  readonly listings = new Map<string, DirectoryEntries>();
  /** The lookups that a new file in a lookup directory can win. */
  readonly open = new Map<string, OpenLookup>();
  /** The file candidates that did not exist at the lookup. */
  readonly absences = new Set<string>();
  /**
   * The real places with no file at the lookup, where a later file can win. The
   * request reports them as absent, also when a file appeared since, so the next
   * check finds that file. They never fail a request.
   */
  readonly vacancies = new Set<string>();
  /**
   * As `vacancies`, for a file in place of a folder, and for a file that wins
   * over a package that is one file. Serve limits the rebuilds that each starts.
   */
  readonly limited = new Set<string>();
  /**
   * The paths of the files that were there at a package lookup of this request,
   * before the file that the lookup gave.
   */
  readonly passed = new Set<string>();
  /**
   * The linked folders of the package copies that a lookup passed, with their
   * real paths. Another target can give a passed copy the missing file.
   */
  readonly folders = new Map<string, string>();
  /** The digest, or `null` for no file, of each manifest that decided a lookup. */
  readonly manifests = new Map<string, string | null>();
  /** The links that esbuild can follow and the operating system cannot, or loops. */
  readonly loops = new Set<string>();
  /** The facts that decided the layouts of workspace packages. */
  readonly layouts = new Map<string, LayoutFact>();
  /** The paths through a link by which stylesheet imports reached a file, and that file. */
  readonly links = new Map<string, string>();

  /** The digest, or `null` for no file, of each file that a plugin loaded through Node. */
  readonly loads = new Map<string, string | null>();

  load(file: string, digest: string | null): void {
    for (const { loads } of this.targets()) loads.set(file, digest);
  }

  file(file: string): void {
    for (const { files } of this.targets()) files.add(file);
  }

  directory(directory: string): void {
    for (const { directories } of this.targets()) directories.add(directory);
  }

  opened(lookup: OpenLookup): void {
    const key = JSON.stringify(lookup);
    for (const { open } of this.targets()) open.set(key, lookup);
  }

  absence(file: string): void {
    for (const { absences } of this.targets()) absences.add(file);
  }

  vacancy(file: string): void {
    for (const { vacancies } of this.targets()) vacancies.add(file);
  }

  limit(file: string): void {
    for (const { limited } of this.targets()) limited.add(file);
  }

  folder(link: string, real: string): void {
    for (const { folders } of this.targets()) folders.set(link, real);
  }

  loop(file: string): void {
    for (const { loops } of this.targets()) loops.add(file);
  }

  link(link: string, file: string): void {
    for (const { links } of this.targets()) links.set(link, file);
  }

  layout(facts: LayoutFacts): void {
    for (const { layouts } of this.targets())
      for (const [key, fact] of facts.entries) layouts.set(key, fact);
  }

  /** Record a manifest, and return false when an earlier digest is different. */
  manifest(file: string, digest: string | null): boolean {
    const prior = this.manifests.get(file);
    if (prior !== undefined && prior !== digest) return false;
    for (const { manifests } of this.targets()) manifests.set(file, digest);
    return true;
  }

  /** Add the lookups of `other`, and return a manifest whose digests differ. */
  merge(other: LookupRecord): string | undefined {
    for (const file of other.files) this.files.add(file);
    for (const directory of other.directories) this.directories.add(directory);
    for (const [key, lookup] of other.open) this.open.set(key, lookup);
    for (const file of other.absences) this.absences.add(file);
    for (const file of other.vacancies) this.vacancies.add(file);
    for (const file of other.limited) this.limited.add(file);
    for (const [link, real] of other.folders) this.folders.set(link, real);
    for (const file of other.loops) this.loops.add(file);
    for (const [key, fact] of other.layouts) this.layouts.set(key, fact);
    for (const [link, file] of other.links) this.links.set(link, file);
    for (const [file, digest] of other.loads) this.loads.set(file, digest);
    for (const [file, digest] of other.manifests) {
      const prior = this.manifests.get(file);
      if (prior !== undefined && prior !== digest) return file;
      this.manifests.set(file, digest);
    }
    return undefined;
  }

  private targets(): readonly LookupRecord[] {
    return [this, ...(active.getStore() ?? [])];
  }
}

/** Also give each lookup of `run` to `record`, which can outlive the request. */
export function recordLookups<T>(record: LookupRecord, run: () => T): T {
  return active.run([...(active.getStore() ?? []), record], run);
}

/**
 * The limited places of `records` that no other lookup needs, and the absent
 * files below each. A file in place of a folder is a change for these files too.
 */
export function limitedFiles(
  records: ReadonlyArray<
    Pick<LookupRecord, "absences" | "files" | "limited" | "vacancies">
  >,
): ReadonlySet<string> {
  const places = new Set(records.flatMap(({ limited }) => [...limited]));
  for (const { files, absences, vacancies } of records)
    for (const needed of [files, absences, vacancies])
      for (const file of needed) places.delete(file);
  if (!places.size) return places;
  const below = records.flatMap(({ vacancies }) =>
    [...vacancies].filter((file) => {
      for (let at = path.dirname(file); ; at = path.dirname(at))
        if (places.has(at)) return true;
        else if (at === path.dirname(at)) return false;
    }),
  );
  return new Set([...places, ...below]);
}
