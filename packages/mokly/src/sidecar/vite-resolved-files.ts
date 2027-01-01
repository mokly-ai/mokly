import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import type { SetupInput } from "./vite-setup-input.js";

type Digest = string | null;

/**
 * The files that a setup found with `require.resolve`, and the candidates before them, in a
 * release where Node runs no hook for that call. The setup can read such a file unseen, so an
 * edit loads the setup again. It can also write the file itself, so a change never fails a
 * request.
 */
export class ResolvedFiles {
  /** The state of each file that kept it while the setup loaded. */
  private readonly loaded = new Map<string, Digest>();
  /** The state whose change loads the setup again. */
  private readonly kept = new Map<string, Digest>();

  /**
   * Whether a later request compares the files. Without one, a plugin that writes a file would
   * only fail the last check of a build.
   */
  watched = false;

  constructor(private readonly paths: ModulePaths) {}

  /**
   * Add the state that the setup found. Nobody can tell a save of the author from a write of
   * the setup, so a file that somebody `wrote` during the load is an input too.
   */
  add(file: string, digest: Digest, wrote: boolean): void {
    if (!wrote) this.loaded.set(file, digest);
    this.kept.set(file, digest);
  }

  has(file: string): boolean {
    return this.kept.has(file);
  }

  /** The files that somebody wrote while the setup loaded. */
  get written(): string[] {
    return [...this.kept.keys()].filter((file) => !this.loaded.has(file));
  }

  /** Each file with the state that a request compares. */
  get inputs(): SetupInput[] {
    return this.watched ? this.named(this.kept) : [];
  }

  /**
   * The files that decide the digest of the setup. A setup can write another text in each
   * load, which must not move the key of each page.
   */
  get reads(): SetupInput[] {
    return this.named(this.loaded);
  }

  /** Each file of a failed setup, with the state now of a file that somebody wrote. */
  get failed(): [string, Digest | undefined][] {
    return [...this.kept.keys()].map((file) => [file, this.loaded.get(file)]);
  }

  /** The files that changed since the setup loaded, or since the last `settle`. */
  get changed(): string[] {
    return [...this.kept].flatMap(([file, digest]) => {
      const now = layoutDigest(file);
      return now === undefined || now === digest ? [] : [file];
    });
  }

  /** Take the state now of each file, or of those that `expects` gives. */
  settle(expects?: (file: string) => boolean): void {
    for (const file of this.changed)
      if (!expects || expects(file))
        this.kept.set(file, layoutDigest(file) ?? null);
  }

  /** Take the state now of each file that appeared after the setup looked for it. */
  settleNew(): void {
    this.settle((file) => this.kept.get(file) === null);
  }

  private named(states: ReadonlyMap<string, Digest>): SetupInput[] {
    return [...states].map(([file, digest]) => ({
      name: this.paths.metadataName(file),
      file,
      digest,
    }));
  }
}
