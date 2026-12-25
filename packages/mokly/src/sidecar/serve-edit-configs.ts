import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { ConfigInputs } from "./config-inputs.js";
import type { PathSettings } from "./config-inputs.js";
import { markedFileEvidence } from "./marked-file-evidence.js";
import { MetadataProof } from "./metadata-proof.js";
import type { ModulePaths } from "./module-paths.js";
import { EVIDENCE_LIMIT } from "./physical-input-reader.js";
import { PhysicalInputs } from "./physical-inputs.js";

interface ConfigReader {
  physical: PhysicalInputs;
  configs: ConfigInputs;
}

/** Read each configuration scope of a Serve edit once, and keep its files as live inputs. */
export class ServeEditConfigs {
  private readonly scopes = new Map<string, PathSettings[] | undefined>();
  private readonly readers: ConfigReader[] = [];

  /** The base files and the configuration files that the constructor read before the compile. */
  private readonly early: ReadonlySet<string>;
  private readonly selected: ReadonlySet<string>;

  /** Read the chain of `directory` before the compile that began at `started`. */
  constructor(
    private readonly paths: ModulePaths,
    directory: string,
    private readonly started: bigint,
  ) {
    this.scope(directory);
    this.early = new Set(this.files());
    this.selected = new Set(this.readers[0]?.configs.files);
  }

  private files(): string[] {
    return this.readers.flatMap(({ configs }) => [...configs.bases.files]);
  }

  /** The possible mappings of a folder, or nothing for a chain that Mokly cannot read. */
  scope(directory: string): PathSettings[] | undefined {
    if (!this.scopes.has(directory)) {
      let reader = this.readers.at(-1);
      if (!reader?.physical.complete) {
        const physical = new PhysicalInputs();
        const configs = new ConfigInputs(physical, this.paths, false);
        reader = { physical, configs };
        this.readers.push(reader);
      }
      this.scopes.set(directory, reader.configs.settings(directory));
    }
    return this.scopes.get(directory);
  }

  /** Add the base files, or drop the marker when a file changed since its read or during the compile. */
  marked(evidence: ReuseEvidence): ReuseEvidence | undefined {
    const inputs = { ...evidence.inputs };
    const first = this.readers[0]?.physical;
    if (first && !markedFileEvidence(first, this.selected)) return undefined;
    for (const { physical, configs } of this.readers) {
      if (!configs.bases.files.size) continue;
      const bases = markedFileEvidence(physical, configs.bases.files);
      if (!bases) return undefined;
      Object.assign(inputs, bases.inputs);
    }
    if (!this.settled()) return undefined;
    const combined = { ...evidence, inputs };
    return Buffer.byteLength(JSON.stringify(combined)) <= EVIDENCE_LIMIT
      ? combined
      : undefined;
  }

  /** A base file that was first read after the compile began must be older than the compile. */
  private settled(): boolean {
    const proof = new MetadataProof(this.started);
    try {
      for (const file of this.files())
        if (!this.early.has(file)) proof.usePath(file);
      return proof.current();
    } catch {
      return false;
    }
  }
}
