import fs from "node:fs/promises";

import type { ReadStates } from "./failed-lookups.js";
import { metadataDigest } from "./file-digests.js";
import { resolutionDirectories } from "./resolution-inputs.js";
import { recordPreviewInputs } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";
import { recordStorybookInputs } from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { layoutInputs } from "./vite-layout-inputs.js";
import { keepViteLookups } from "./vite-owner-aliases.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { SetupSnapshot } from "./vite-setup-snapshot.js";

/** Keep live reuse and core watch inputs alongside the Vite recipe. */
export async function viteMetadata(
  input: ViteInputs,
  setup: SetupSnapshot,
  graphFiles: ReadonlySet<string>,
  storybookInputs?: StorybookInputs,
  previewProbe?: PreviewProbe,
  missing: ReadStates = new Map(),
) {
  const { params, paths, peers } = input;
  keepViteLookups(paths, input.lookup.setupLookups);
  const inputs: Record<string, string | null> = {};
  const metadataInputs: Record<string, string | null> = {};
  const record = async (file: string, bytes?: Uint8Array) => {
    metadataInputs[paths.metadataName(file)] = inputs[file] =
      await metadataDigest(file, inputs, bytes);
  };
  for (const [file, bytes] of input.files) {
    inputs[file] = await metadataDigest(file, inputs, bytes);
    if (!graphFiles.has(file))
      metadataInputs[paths.metadataName(file)] = inputs[file];
  }
  if (previewProbe)
    await recordPreviewInputs(
      params.sourceRoot,
      previewProbe,
      inputs,
      metadataInputs,
    );
  recordStorybookInputs(paths, storybookInputs, inputs, metadataInputs);
  for (const name of ["react/package.json", "react-dom/package.json"]) {
    const file = peers[name];
    if (typeof file === "string") await record(file, await fs.readFile(file));
  }
  const directories = await resolutionDirectories(
    paths,
    [
      ...input.files.keys(),
      ...[...setup.configuration.values()].flatMap(({ file }) =>
        file ? [file] : [],
      ),
    ],
    inputs,
    metadataInputs,
  );
  for (const [file, digest] of input.pluginInputs)
    metadataInputs[paths.metadataName(file)] = inputs[file] = digest;
  for (const { name, file, digest, looped } of [
    ...setup.inputs,
    ...setup.settings.values(),
  ]) {
    if (file && looped) paths.lookups.loop(file);
    metadataInputs[name] = digest;
    if (file) inputs[file] = digest;
  }
  for (const [file, probe] of setup.probes) {
    // A file at a candidate that reached none must start a new request.
    const digest =
      probe?.kind === "file"
        ? setup.configuration.get(probe.real)?.digest
        : null;
    if (digest !== undefined && inputs[file] === undefined)
      metadataInputs[paths.metadataName(file)] = inputs[file] = digest;
  }
  // The alias decision depends on this path and the state seen at lookup time.
  for (const [file, digest] of [...paths.lookups.manifests].sort(([a], [b]) =>
    a.localeCompare(b),
  ))
    metadataInputs[paths.metadataName(file)] = inputs[file] = digest;
  // A module that appears at such a place lets the failed renderer compile.
  for (const [file, state] of missing)
    if (inputs[file] === undefined)
      metadataInputs[paths.metadataName(file)] = inputs[file] =
        state === null ? null : await metadataDigest(file, inputs);
  const layouts = layoutInputs(input, setup);
  return {
    inputs,
    metadataInputs,
    paths,
    layouts,
    modules: input.files,
    ...directories,
  };
}
