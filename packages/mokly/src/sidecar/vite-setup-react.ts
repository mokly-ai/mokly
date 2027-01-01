import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import type { ResolveHookContext } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCallSites } from "node:util";

import { FreshViteWorker } from "./vite-errors.js";
import { nodeFile, required } from "./vite-node-files.js";

/** The URL of the selected React for an import of a module, or nothing where no rule selects it. */
export type SelectReact = (
  specifier: string,
  parentURL: string,
) => string | undefined;

/** One request that evaluates or renders a generation. */
interface Evaluation {
  select: SelectReact;
  /** Whether a page reached a module with another React. Its code can catch the error. */
  stale: boolean;
  /** The setup modules that the request reached. A setup can still load one of them. */
  reached: Set<string>;
  ended: boolean;
}

/** One import that a module got. `from` is the file that the lookup started from. */
interface Import {
  specifier: string;
  from: string;
  url: string;
  /** The folder of a React whose path the module asked for, when it loaded another file there. */
  folder?: string;
}

/** One `require` that runs now. */
interface Request {
  key: string;
  caller: string;
  specifier: string;
}

/** More frames than one call of Node and its hooks has. */
const callSites = 60;
const own = new URL(".", import.meta.url).href;
/** A request for React or React DOM, or for a file of one of them. */
export const reactImport = /^(react|react-dom)(?:\/|$)/;
const { cache } = createRequire(import.meta.url);
const active = new AsyncLocalStorage<Evaluation | undefined>();
/** The modules that Node loaded for a setup. Node keeps them for the life of the process. */
const setupModules = new Set<string>();
/** The imports of each of these modules. */
const imports = new Map<string, Map<string, Import>>();
/** What each `require` selected. Node runs no hook again for a folder and a name that it knows. */
const requires = new Map<string, string>();
/** The React paths that the modules of each installed package asked for, by the found file. */
const found = new Map<string, Map<string, Import>>();
/** The modules of the setups that hold another React than the one of `select`. */
let others: { select: SelectReact; modules: Set<string> } | undefined;
let running: Request | undefined;

/** Run a request, and ask for a fresh worker when it reaches a setup module with another React. */
export async function withSelectedReact<T>(
  select: SelectReact | undefined,
  run: () => Promise<T>,
): Promise<T> {
  if (!select) return active.run(undefined, run);
  const evaluation: Evaluation = {
    select,
    stale: false,
    reached: new Set(),
    ended: false,
  };
  const end = () => {
    for (const url of evaluation.reached)
      if (otherReact(select).has(url)) evaluation.stale = true;
    evaluation.ended = true;
    if (evaluation.stale) throw new FreshViteWorker();
  };
  let result: T;
  try {
    result = await active.run(evaluation, run);
  } catch (error) {
    end();
    throw error;
  }
  end();
  return result;
}

/** Keep a module that Node loads now, unless a generation asks for it. */
export function recordReactLoad(url: string): void {
  const size = setupModules.size;
  if (active.getStore()) setupModules.delete(url);
  else setupModules.add(url);
  if (setupModules.size !== size) others = undefined;
}

/** Keep what Node selected for an import of a setup. */
export function recordSetupReact(
  specifier: string,
  context: ResolveHookContext,
  url: string,
): void {
  if (!active.getStore()) record(specifier, context, url);
}

/** Refuse an import of a generation that gives a setup module with another React. */
export function checkSelectedReact(
  specifier: string,
  context: ResolveHookContext,
  url: string,
): void {
  // Mokly itself imports only the module runner of Vite.
  if (record(specifier, context, url) && !context.parentURL?.startsWith(own))
    check(url);
}

/** Keep an import, and tell whether it loads the module. */
function record(
  specifier: string,
  { conditions, parentURL }: ResolveHookContext,
  url: string,
): boolean {
  if (!parentURL?.startsWith("file:")) return false;
  if (!required(conditions)) {
    if (setupModules.has(parentURL))
      if (finds()) recordReactPath(specifier, parentURL, url);
      else recordImport(parentURL, { specifier, from: parentURL, url });
    return true;
  }
  // No `require` runs for a `require.resolve`.
  if (
    running?.specifier !== specifier ||
    running.caller !== fileURLToPath(parentURL)
  ) {
    recordReactPath(specifier, parentURL, url);
    return false;
  }
  if (url.startsWith("file:")) requires.set(running.key, url);
  return true;
}

/** Run a `require` of `module`. */
export function requireWithReact<T>(
  module: NodeJS.Module,
  specifier: string,
  run: () => T,
): T {
  const caller = module.filename as string | null;
  if (caller === null || !path.isAbsolute(caller)) return run();
  const key = `${path.dirname(caller)}\0${specifier}`;
  const outer = running;
  running = { key, caller, specifier };
  try {
    const result = run();
    const url = requires.get(key);
    if (url === undefined) return result;
    const from = pathToFileURL(caller).href;
    const selected = active.getStore()?.select(specifier, from);
    if (selected !== undefined && !sameModule(selected, url)) refuse();
    check(url);
    recordImport(owner(module, from), { specifier, from, url });
    return result;
  } finally {
    running = outer;
  }
}

/** The module that runs a `require`. `createRequire` can name any other file. */
function owner(module: NodeJS.Module, from: string): string {
  if (cache[module.filename] === module || active.getStore()) return from;
  const caller = getCallSites(callSites)
    .map(({ scriptName }) => scriptName)
    .find((name) => !name.startsWith("node:") && !name.startsWith(own));
  return caller !== undefined && path.isAbsolute(caller)
    ? pathToFileURL(caller).href
    : (caller ?? from);
}

/** Whether `import.meta.resolve` asks now. It loads no module. */
function finds(): boolean {
  return getCallSites(callSites).some(
    ({ scriptName }) =>
      scriptName === "node:internal/modules/esm/initialize_import_meta",
  );
}

/** Whether two files give the same module, also when one file only passes the other on. */
function sameModule(one: string, two: string): boolean {
  if (one === two) return true;
  const [first, second] = [one, two].map((url) => cache[nodeFile(url) ?? ""]);
  return first !== undefined && first.exports === second?.exports;
}

/** Keep that an installed module asked for the path of a React. */
export function recordReactPath(
  specifier: string,
  from: string,
  url: string,
): void {
  const folder = packageFolder(from);
  if (folder === undefined || !reactImport.test(specifier)) return;
  let paths = found.get(folder);
  if (!paths) found.set(folder, (paths = new Map()));
  paths.set(url, { specifier, from, url });
}

function packageFolder(url: string): string | undefined {
  return /^file:.*\/node_modules\/(?:@[^/]+\/)?[^/]+/.exec(url)?.[0];
}

/** The import of a React by its name, for a load by a path that the package of `owner` asked for. */
function namedImport(owner: string, got: Import): Import {
  const { specifier, url } = got;
  if (!path.isAbsolute(specifier) && !specifier.startsWith("file:")) return got;
  // The manifest of a React is no React.
  if (nodeFile(url)?.endsWith(".json")) return got;
  const paths = found.get(packageFolder(owner) ?? "");
  const exact = paths?.get(url);
  if (exact) return exact;
  for (const { specifier, from, url: file } of paths?.values() ?? []) {
    const folder = file.slice(0, file.lastIndexOf("/") + 1);
    const [, name] = reactImport.exec(specifier) ?? [];
    if (
      name &&
      url.startsWith(folder) &&
      packageFolder(url) === packageFolder(file)
    )
      return { specifier: name, from, url, folder };
  }
  return got;
}

function recordImport(owner: string, got: Import): void {
  if (!setupModules.has(owner)) return;
  const found = namedImport(owner, got);
  const key = `${found.specifier}\0${found.from}\0${found.url}`;
  const known = imports.get(owner);
  if (known?.has(key)) return;
  if (known) known.set(key, found);
  else imports.set(owner, new Map([[key, found]]));
  others = undefined;
}

function check(url: string): void {
  const evaluation = active.getStore();
  if (!evaluation || !setupModules.has(url)) return;
  if (!otherReact(evaluation.select).has(url)) evaluation.reached.add(url);
  else if (!finds()) refuse();
}

function refuse(): void {
  const evaluation = active.getStore();
  // Code that runs on after its request keeps what Node gives it.
  if (!evaluation || evaluation.ended) return;
  evaluation.stale = true;
  throw new FreshViteWorker();
}

/** The setup modules that got another React than `select` gives, directly or through an import. */
function otherReact(select: SelectReact): Set<string> {
  if (others?.select === select) return others.modules;
  const modules = new Set<string>();
  const importers = new Map<string, string[]>();
  for (const parent of setupModules)
    for (const { specifier, from, url, folder } of imports
      .get(parent)
      ?.values() ?? []) {
      const selected = select(specifier, from);
      if (
        selected !== undefined &&
        !sameModule(selected, url) &&
        (folder === undefined || !selected.startsWith(folder))
      )
        modules.add(parent);
      const known = importers.get(url);
      if (known) known.push(parent);
      else importers.set(url, [parent]);
    }
  for (const module of modules)
    for (const importer of importers.get(module) ?? []) modules.add(importer);
  others = { select, modules };
  return modules;
}
