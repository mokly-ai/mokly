import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { ConfigInputs } from "./config-inputs.js";
import type { PathSettings } from "./config-inputs.js";
import { markedFileEvidence } from "./marked-file-evidence.js";
import type { ModulePaths } from "./module-paths.js";
import { EVIDENCE_LIMIT } from "./physical-input-reader.js";
import { PhysicalInputs } from "./physical-inputs.js";

interface ConfigReader {
  physical: PhysicalInputs;
  configs: ConfigInputs;
}

/** Read each configuration scope of a Serve edit once, and keep its base files as live inputs. */
export class ServeEditConfigs {
  private readonly scopes = new Map<string, PathSettings[] | undefined>();
  private readonly readers: ConfigReader[] = [];

  constructor(private readonly paths: ModulePaths) {}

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

  /** Add the base files, or drop the marker when their record is not complete and current. */
  marked(evidence: ReuseEvidence): ReuseEvidence | undefined {
    const inputs = { ...evidence.inputs };
    for (const { physical, configs } of this.readers) {
      if (!configs.bases.files.size) continue;
      const bases = markedFileEvidence(physical, configs.bases.files);
      if (!bases) return undefined;
      Object.assign(inputs, bases.inputs);
    }
    const combined = { ...evidence, inputs };
    return Buffer.byteLength(JSON.stringify(combined)) <= EVIDENCE_LIMIT
      ? combined
      : undefined;
  }
}
