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

/** One `require` that runs now, with the URL that Node selects for it. */
interface Request {
  key: string;
  caller: string;
  specifier: string;
  url?: string;
}

/** More frames than one call of Node and its hooks has. */
const callSites = 60;
const own = new URL(".", import.meta.url).href;
const { cache } = createRequire(import.meta.url);
const active = new AsyncLocalStorage<Evaluation | undefined>();
/** The modules that Node loaded for a setup. Node keeps them for the life of the process. */
const setupModules = new Set<string>();
/** The URL that each of these modules got for each of its imports. */
const imports = new Map<string, Map<string, string>>();
/** What each `require` selected. Node runs no hook again for a folder and a name that it knows. */
const requires = new Map<string, string>();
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
    if (setupModules.has(parentURL) && !finds())
      recordImport(parentURL, specifier, url);
    return true;
  }
  // No `require` runs for a `require.resolve`.
  if (
    running?.specifier !== specifier ||
    running.caller !== fileURLToPath(parentURL)
  )
    return false;
  running.url = url;
  requires.set(running.key, url);
  return true;
}

/** Run a `require` of the module `caller`. */
export function requireWithReact<T>(
  caller: string | null,
  specifier: string,
  run: () => T,
): T {
  if (caller === null || !path.isAbsolute(caller)) return run();
  const key = `${path.dirname(caller)}\0${specifier}`;
  const parentURL = pathToFileURL(caller).href;
  const known = requires.get(key);
  if (known !== undefined) {
    const selected = active.getStore()?.select(specifier, parentURL);
    if (selected !== undefined && !sameModule(selected, known)) refuse();
    check(known);
  }
  const outer = running;
  const request: Request = { key, caller, specifier };
  running = request;
  try {
    const result = run();
    const url = requires.get(key);
    if (url !== undefined) recordImport(owner(parentURL), specifier, url);
    return result;
  } catch (error) {
    // Node keeps no module that failed, and looks for it again.
    if (request.url !== undefined) requires.delete(key);
    throw error;
  } finally {
    running = outer;
  }
}

/** The module that runs a `require`. `createRequire` can name any other file. */
function owner(parentURL: string): string {
  if (setupModules.has(parentURL) || active.getStore()) return parentURL;
  const caller = getCallSites(callSites)
    .map(({ scriptName }) => scriptName)
    .find((name) => !name.startsWith("node:") && !name.startsWith(own));
  return caller !== undefined && path.isAbsolute(caller)
    ? pathToFileURL(caller).href
    : (caller ?? parentURL);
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

function recordImport(parentURL: string, specifier: string, url: string): void {
  if (!setupModules.has(parentURL)) return;
  const known = imports.get(parentURL);
  if (known?.get(specifier) === url) return;
  if (known) known.set(specifier, url);
  else imports.set(parentURL, new Map([[specifier, url]]));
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
    for (const [specifier, url] of imports.get(parent) ?? []) {
      const selected = select(specifier, parent);
      if (selected !== undefined && !sameModule(selected, url))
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
