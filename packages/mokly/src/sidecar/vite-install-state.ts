import { createHash } from "node:crypto";
import fs from "node:fs";

import { fileDigest } from "./file-digests.js";
import { pathState } from "./file-states.js";
import {
  installStateDigest,
  installStateFiles,
} from "./install-state-files.js";
import type { InstallStateFile } from "./install-state-files.js";
import { reportMainLoad } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { regularFile } from "./pnp-files.js";
import { INSTALLED_INPUT_PREFIX } from "./source-dependencies.js";
import { retainNodeFiles } from "./vite-node-peers.js";

/**
 * The installation at the start of a Vite request. Node loads the files inside an installed
 * package itself, so the state files of the package manager stand for them.
 */
export class ViteInstallState {
  /** The digest of each state file, or `null` for an absent one, by its path. */
  readonly files = new Map<string, string | null>();
  private readonly names = new Map<string, string>();
  private readonly present: { state: InstallStateFile; bytes: Buffer }[] = [];

  /**
   * Node keeps each package that a process loaded, so another installation needs a fresh
   * process. The state is from before the request loads a package. An install that ends during
   * the request then leaves another state, and Serve builds again.
   */
  constructor(readonly paths: ModulePaths) {
    for (const state of paths.dependencyRoots.flatMap(installStateFiles)) {
      const bytes = stateBytes(state.file);
      if (bytes === undefined) continue;
      const name = this.name(state);
      if (name !== undefined) this.names.set(state.file, name);
      this.files.set(
        state.file,
        bytes && createHash("sha256").update(bytes).digest("hex"),
      );
      if (bytes) this.present.push({ state, bytes });
    }
    retainNodeFiles(this.files);
  }

  /** What the state files say about the installation. Both sides of a comparison can share one. */
  digest(): string {
    const digests = this.present.map(({ state, bytes }) =>
      installStateDigest(state, bytes),
    );
    return createHash("sha256").update(JSON.stringify(digests)).digest("hex");
  }

  record(
    inputs: Record<string, string | null>,
    metadataInputs: Record<string, string | null>,
  ): void {
    for (const [file, digest] of this.files) {
      inputs[file] = digest;
      const name = this.names.get(file);
      if (name !== undefined) metadataInputs[name] = digest;
    }
  }

  /**
   * Tell Serve which state files changed during the request. A plugin can write one in each
   * request, and Serve then limits the rebuilds in a row.
   */
  async settle(): Promise<void> {
    const { sourceRoot } = this.paths;
    const written = [];
    for (const [file, before] of this.files) {
      if (!inside(sourceRoot, file)) continue;
      const state = pathState(file);
      const digest = await fileDigest(file).catch(() => null);
      if (digest === before) continue;
      const same = pathState(file) === state;
      written.push({
        path: logical(sourceRoot, file),
        digest: same ? digest : null,
        state,
      });
    }
    if (written.length)
      reportMainLoad({
        sourceRoot,
        inputs: {},
        written,
        links: [],
        folders: {},
        found: {},
      });
  }

  /**
   * The base side can use the installation of the working tree. A key that holds the name of a
   * state file then needs one name on both sides.
   */
  private name({ file, content }: InstallStateFile): string | undefined {
    const { paths } = this;
    if (inside(paths.sourceRoot, file) || paths.dependencyDirectory(file))
      return paths.metadataName(file);
    const root = paths.repositoryRoots.find((root) => inside(root, file));
    return root && !content
      ? INSTALLED_INPUT_PREFIX + logical(root, file)
      : undefined;
  }
}

/** The bytes of a file, `null` for no file, or `undefined` without a read. */
function stateBytes(file: string): Buffer | null | undefined {
  try {
    return regularFile(file) ? fs.readFileSync(file) : null;
  } catch {
    return undefined;
  }
}
