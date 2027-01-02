import fs from "node:fs";
import path from "node:path";

import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { TemplateImport } from "../generated/sidecar/TemplateImport.js";

import { everyInput } from "./file-digests.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { limitedFiles } from "./resolution-lookups.js";
import { matchedEntries } from "./template-imports.js";
import type { TemplateLookup } from "./template-imports.js";

/** `skipped` in `crates/mokly-catalogue/src/template_imports.rs` holds the same names. */
const skipped = (folder: string) =>
  folder === "node_modules" || folder === ".git";

/** The evidence of the template imports of a compile. */
type Templates = Pick<
  CompiledGeneration,
  "limitedPlaces" | "passedFolders" | "templateImports" | "templateStarts"
>;

/** The lookups that a reuse check repeats. No name exists for a folder outside the roots. */
export function templateEvidence(
  lookups: readonly TemplateLookup[],
  paths: Pick<ModulePaths, "metadataName">,
): Templates {
  const starts: Record<string, string> = {};
  const imports = new Map<string, TemplateImport>();
  for (const lookup of lookups) {
    const { written, directory, expression, nested, files, links } = lookup;
    starts[written] = real(directory);
    const key = JSON.stringify([directory, expression]);
    if (imports.has(key)) continue;
    try {
      const name = paths.metadataName(directory);
      const recorded = (file: string) =>
        !file.split("/").slice(0, -1).some(skipped);
      const folder = real(directory);
      const targets = links
        .filter(([file]) => recorded(file))
        .map(([file, at]): [string, string] => [
          path.join(folder, file),
          loaded(at),
        ]);
      const value = { directory, name, expression, nested };
      imports.set(key, {
        ...value,
        files: files.filter(recorded).sort(),
        ...(targets.length ? { links: targets.sort(byName) } : {}),
      });
    } catch (error) {
      if (!(error instanceof OutsideRootsError)) throw error;
    }
  }
  return {
    ...(lookups.length ? { templateStarts: starts } : {}),
    ...(imports.size ? { templateImports: [...imports.values()] } : {}),
  };
}

/** The names of the limited places of `requests`. */
export function limitedPlaces(
  ...requests: readonly ModulePaths[]
): Pick<CompiledGeneration, "limitedPlaces"> {
  const files = limitedFiles(requests.map(({ lookups }) => lookups));
  const names = requests.flatMap((paths) =>
    [...paths.lookups.limited, ...paths.lookups.vacancies]
      .filter((file) => files.has(file))
      .map((file) => paths.metadataName(file)),
  );
  return names.length ? { limitedPlaces: [...new Set(names)].sort() } : {};
}

/** The evidence of `templates`, with that of the package lookups of `requests`. */
export function withPackages(
  templates: Templates,
  ...requests: readonly ModulePaths[]
): Templates {
  templates = { ...templates, ...limitedPlaces(...requests) };
  const linked = requests.flatMap(({ lookups }) => [...lookups.folders]);
  if (!linked.length) return templates;
  const starts = { ...Object.fromEntries(linked), ...templates.templateStarts };
  const passed = linked
    .map(([link]) => link)
    .filter((link) => !Object.hasOwn(templates.templateStarts ?? {}, link));
  return {
    ...templates,
    templateStarts: starts,
    ...(passed.length && { passedFolders: [...new Set(passed)].sort() }),
  };
}

/** Whether each lookup of a compile still starts in the recorded folder and matches its files. */
export async function currentTemplates({
  templateImports,
  templateStarts,
}: Templates): Promise<boolean> {
  return (
    Object.entries(templateStarts ?? {}).every(
      ([written, directory]) => real(written) === directory,
    ) && (await everyInput(templateImports ?? [], currentTemplate))
  );
}

/** The path that the core gives a file that esbuild loaded, unless a link took its place since. */
function loaded(file: string): string {
  try {
    return fs.realpathSync(file) === file ? real(file) : file;
  } catch {
    return file;
  }
}

/** The path that the core also gives an entry. An entry that is gone keeps its written path. */
export function real(entry: string): string {
  try {
    return fs.realpathSync.native(entry);
  } catch {
    return entry;
  }
}

function byName([one]: [string, string], [other]: [string, string]): number {
  return one < other ? -1 : one > other ? 1 : 0;
}

/**
 * A file that appeared during the compile is not among the recorded files. A link leads to the
 * recorded file, and a file that is no link has no record of one.
 */
async function currentTemplate({
  directory,
  files,
  links = [],
  ...pattern
}: TemplateImport): Promise<boolean> {
  const names: string[] = [];
  const targets = new Map(links);
  if (links.some(([link, target]) => real(link) !== target)) return false;
  const folder = real(directory);
  for (const [name, entry] of await matchedEntries(
    directory,
    pattern,
    undefined,
    skipped,
  ))
    if (!entry.isSymbolicLink()) names.push(name);
    else if (reachesFile(path.join(directory, name))) {
      if (!targets.has(path.join(folder, name))) return false;
      names.push(name);
    }
  return JSON.stringify(names.sort()) === JSON.stringify(files);
}

function reachesFile(link: string): boolean {
  try {
    return !fs.statSync(link).isDirectory();
  } catch {
    // A link can also lead to itself.
    return false;
  }
}
