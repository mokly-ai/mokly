import fs from "node:fs";
import path from "node:path";

import type { ExpectedWrites } from "../generated/sidecar/ExpectedWrites.js";

import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import type { ViteContext } from "./vite-context.js";
import { changedLateFiles, startLateLoads } from "./vite-late-loads.js";
import { currentViteReportDigest } from "./vite-plugin-inputs.js";

/** The state of each file by its logical name, or `null` for an absent file. */
type FileDigests = Record<string, string | null>;

/**
 * The writes of one request to files that Vite or a plugin can keep in memory. The
 * sidecar cannot tell an edit of a user from the write of a plugin. So the core names
 * the files that an equal request changed before, and only those take their new state
 * without a fresh worker.
 */
export class RequestWrites {
  private readonly expected: Map<string, string | null | undefined>;
  private readonly started = Date.now();

  constructor(
    private readonly paths: ModulePaths,
    private readonly writes: ExpectedWrites,
  ) {
    this.expected = new Map(
      writes.files.map((name) => [name, this.digest(name)]),
    );
    startLateLoads(paths.sourceRoot, (file) => this.expects(file));
  }

  /**
   * Start a request. A setup takes the state that a repeated write left in a request of
   * another worker, because that write is no edit.
   */
  async start(contexts: Iterable<ViteContext>): Promise<void> {
    const { states = {} } = this.writes;
    for (const context of contexts)
      await context.settle((file) => {
        const name = this.paths.metadataName(file);
        return (
          Object.hasOwn(states, name) && states[name] === layoutDigest(file)
        );
      });
  }

  expects(file: string): boolean {
    return this.expected.has(this.paths.metadataName(file));
  }

  /**
   * The winners that appeared in this lookup directory during the last equal requests.
   * Nothing when the last one did not change the directory.
   */
  directoryWinners(name: string): readonly string[] | undefined {
    const { directories = {} } = this.writes;
    return Object.hasOwn(directories, name) ? directories[name] : undefined;
  }

  /** Whether the request changed an expected file, also one that no setup keeps yet. */
  rewrote(file: string): boolean {
    const name = this.paths.metadataName(file);
    return this.expects(file) && this.digest(name) !== this.expected.get(name);
  }

  /** Whether the file has a modification time after the start of the request. */
  wrote(file: string): boolean {
    try {
      return fs.statSync(file).mtimeMs >= this.started;
    } catch {
      return false;
    }
  }

  /**
   * End a request. Give each file that changed while it ran, with its state now, and
   * let the setups of `contexts` keep the state now of each expected one. A setup that
   * keeps an earlier state of another file needs a fresh worker for its next request.
   * `written` names more files that changed.
   */
  async settle(
    contexts: readonly ViteContext[],
    written: readonly string[],
  ): Promise<FileDigests> {
    const changed: FileDigests = {};
    for (const [name, before] of this.expected) {
      const now = this.digest(name);
      if (now !== undefined && now !== before) changed[name] = now;
    }
    const outdated = [...changedLateFiles(), ...written];
    for (const context of contexts)
      outdated.push(...(await context.outdated()));
    for (const file of outdated) {
      const now = await currentViteReportDigest(file);
      if (now !== undefined) changed[this.paths.metadataName(file)] = now;
    }
    for (const context of contexts)
      await context.settle((file) => this.expects(file));
    return changed;
  }

  private digest(name: string): string | null | undefined {
    return layoutDigest(path.resolve(this.paths.sourceRoot, name));
  }
}
