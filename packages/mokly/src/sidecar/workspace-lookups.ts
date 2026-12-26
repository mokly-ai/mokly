import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { missingFile } from "./file-digests.js";
import { layoutDigest } from "./layout-facts.js";
import type { LayoutFacts } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { mergedEvidence } from "./workspace-evidence.js";
import { recordFolder, WorkspaceFiles } from "./workspace-files.js";
import type { FileProbe } from "./workspace-files.js";
import type { LayoutFile } from "./workspace-layouts.js";
import type { WorkspaceSourceFiles } from "./workspace-sources.js";

/** Keep file probes on the selected side and observe them before resolving. */
export class WorkspaceLookups implements WorkspaceSourceFiles {
  private capture = new PhysicalInputs();
  private readonly probed = new Map<string, FileProbe>();
  private readonly directories = new Map<string, boolean>();
  private readonly digests = new Map<string, string>();
  private readonly observed = new Set<string>();
  private readonly metadataFiles = new Map<string, boolean>();
  private readonly buildFiles = new Set<string>();
  /** The digest of each file whose presence decided a layout. */
  private readonly markers = new Map<string, string | null | undefined>();
  private readonly files: WorkspaceFiles;

  constructor(private readonly paths: ModulePaths) {
    this.files = new WorkspaceFiles(paths);
  }

  get configurationDirectory(): string {
    return this.paths.configurationDirectory;
  }

  recordInto(capture: PhysicalInputs): void {
    this.capture = capture;
  }

  *fileObservations(): Iterable<[string, string | null | undefined]> {
    for (const file of this.observed) {
      const probe = this.probed.get(file);
      if (probe?.kind === "absent") yield [file, null];
      if (probe?.kind === "file")
        yield [
          file,
          this.digests.get(probe.real) ??
            this.capture.identityInputs.get(probe.real),
        ];
    }
    yield* this.files.installed;
  }

  configuration(file: string, facts: LayoutFacts): LayoutFile | undefined {
    const located = this.files.locate(file);
    this.files.recordLinks(file, facts);
    if (located.kind !== "source")
      return this.files.read(located, this.capture, facts);
    if (located.selected !== located.file)
      this.capture.canonicalFile(located.selected);
    if (this.folder(located.file)) {
      facts.content(located.file, null);
      return undefined;
    }
    const result = this.observeFile(located.file);
    if (result.kind === "absent") facts.content(located.file, null);
    else facts.reached(located.file, result.real);
    if (result.kind !== "file") return undefined;
    let digest: string | undefined;
    try {
      const text = this.read(result.real);
      digest = this.digests.get(result.real);
      return { directory: path.dirname(result.real), text };
    } finally {
      facts.content(located.file, digest);
    }
  }

  present(file: string, facts: LayoutFacts): boolean {
    const result = this.observe(file);
    if (result.kind !== "absent") facts.reached(file, result.real);
    if (result.kind !== "unavailable" || result.vacant)
      facts.presence(
        file,
        result.kind === "file",
        result.kind === "file" ? this.markerDigest(file) : null,
      );
    return result.kind === "file";
  }

  private markerDigest(file: string): string | null | undefined {
    if (!this.markers.has(file)) this.markers.set(file, layoutDigest(file));
    return this.markers.get(file);
  }

  layout(facts: LayoutFacts): void {
    this.paths.lookups.layout(facts);
  }

  /** Record the manifest digest or absence when the caller needs lookup evidence. */
  manifest(file: string, record: boolean): string | null | undefined {
    const result = this.probe(file);
    try {
      return result.kind === "file" ? this.contents(result.real) : undefined;
    } catch {
      return null;
    } finally {
      if (record) this.metadata(file);
    }
  }

  private probe(file: string): FileProbe {
    const previous = this.probed.get(file);
    if (previous !== undefined) return previous;
    const result = this.check(file);
    this.probed.set(file, result);
    return result;
  }

  private check(file: string): FileProbe {
    const confined = this.confined(path.dirname(file));
    let real: string | undefined;
    try {
      real = fs.realpathSync.native(file);
      const regular = fs.statSync(real).isFile();
      const own = confined && this.paths.repositoryOwned(real);
      return own && regular
        ? { kind: "file", real }
        : { kind: "unavailable", real, vacant: own && !regular };
    } catch (error) {
      return confined && missingFile(error)
        ? { kind: "absent" }
        : { kind: "unavailable", real };
    }
  }

  private observe(file: string): FileProbe {
    const result = this.probe(file);
    if (result.kind === "unavailable") {
      this.capture.complete = false;
      return result;
    }
    if (this.observed.has(file)) return result;
    this.observed.add(file);
    const expected = result.kind === "file" ? result.real : undefined;
    if (this.capture.canonicalFile(file) !== expected)
      this.capture.complete = false;
    return result;
  }

  metadata(written: string): void {
    const located = this.files.locate(written);
    if (located.kind === "outside") return;
    const { file } = located;
    if (located.kind !== "source") {
      if (this.files.installed.has(file)) this.paths.lookups.file(file);
      return;
    }
    let available = this.metadataFiles.get(file);
    if (available === undefined) {
      available =
        !this.folder(file) && this.observeFile(file).kind !== "unavailable";
      this.metadataFiles.set(file, available);
    }
    if (available) this.paths.lookups.file(file);
  }

  /** Record a folder of this side in the place of a configuration file. */
  private folder(file: string): boolean {
    if (this.probe(file).kind !== "unavailable" || !this.confined(file))
      return false;
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isDirectory())
      return false;
    recordFolder(file, this.capture);
    return true;
  }

  private observeFile(file: string): FileProbe {
    const result = this.observe(file);
    if (result.kind === "unavailable") return result;
    if (result.kind === "absent") {
      if (this.capture.file(file, true)?.kind !== "absent")
        this.capture.complete = false;
      return result;
    }
    const observed = this.capture.file(result.real, true);
    const digest = this.digests.get(result.real);
    if (
      observed?.kind !== "file" ||
      (digest !== undefined && observed.digest !== digest)
    )
      this.capture.complete = false;
    return result;
  }

  candidate(file: string): string | undefined {
    const result = this.observeCandidate(file);
    if (result.kind === "file") return result.real;
  }

  buildTarget(file: string): boolean {
    const result = this.observeCandidate(file);
    if (this.capture.complete && result.kind === "file")
      this.buildFiles.add(result.real);
    return result.kind !== "unavailable";
  }

  /** Retain package search paths and links in private reuse evidence. */
  packageLookup(file: string): void {
    this.capture.file(file);
  }

  /** Compare the bytes of the installed manifest and retain its lookup path. */
  installationManifest(file: string): string | undefined {
    this.packageLookup(file);
    const captured = this.capture.inspectMetadata(file);
    if (captured) return captured.bytes?.toString("utf8");
    try {
      return fs.readFileSync(file, "utf8");
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
  }

  /** Keep native resolution targets and links without reading their contents. */
  nativeTarget(file: string): string | undefined {
    const captured = this.capture.canonicalFile(file);
    if (this.capture.complete) {
      if (captured !== undefined) this.buildFiles.add(captured);
      return captured;
    }
    try {
      return fs.realpathSync.native(file);
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
  }

  private observeCandidate(file: string): FileProbe {
    const result = this.observe(file);
    if (result.kind !== "unavailable")
      this.paths.lookups.directory(path.dirname(file));
    if (result.kind === "absent") this.paths.lookups.absence(file);
    return result;
  }

  /** Whether the nearest existing folder is a repository folder of this side. */
  confined(directory: string): boolean {
    const previous = this.directories.get(directory);
    if (previous !== undefined) return previous;
    let confined: boolean;
    try {
      confined = this.paths.repositoryOwned(fs.realpathSync.native(directory));
    } catch (error) {
      const parent = path.dirname(directory);
      confined =
        missingFile(error) && parent !== directory && this.confined(parent);
    }
    this.directories.set(directory, confined);
    return confined;
  }

  private read(file: string): string {
    try {
      return this.contents(file);
    } finally {
      this.observeFile(file);
    }
  }

  private contents(file: string): string {
    const bytes = fs.readFileSync(file);
    const digest = createHash("sha256").update(bytes).digest("hex");
    const previous = this.digests.get(file);
    if (previous !== undefined && previous !== digest)
      this.capture.complete = false;
    this.digests.set(file, digest);
    return bytes.toString("utf8");
  }

  /** Keep content evidence for workspace files that the restored require can load. */
  runtimeFiles(files: Iterable<string | null>): void {
    for (const file of files) {
      if (!file || !path.isAbsolute(file) || !this.paths.repositoryOwned(file))
        continue;
      if (this.capture.file(file)?.kind !== "file") {
        this.capture.complete = false;
        return;
      }
    }
  }

  /** An unresolved require may load any recorded workspace build. */
  runtimeBuilds(): void {
    this.runtimeFiles(this.buildFiles);
  }

  marked(evidence: ReuseEvidence | undefined): ReuseEvidence | undefined {
    if (!evidence || !this.capture.complete) return undefined;
    if (!this.capture.inputs.size) return evidence;
    const workspace = Object.fromEntries(this.capture.inputs);
    if (!this.capture.markedCurrent({ ...evidence, inputs: workspace }))
      return undefined;

    return mergedEvidence(evidence, this.capture.inputs);
  }
}
