import type { Plugin, Rollup } from "vite";

import { insertedMap, type CodeChange } from "./change-maps.js";
import {
  compiledTags,
  siteInsertions,
  type CompiledTag,
} from "./compiled-jsx.js";
import type { ModuleForm } from "./module-edits.js";
import {
  jsxTags,
  originalTags,
  swapsTags,
  type Tag,
} from "./moved-positions.js";
import { StoryBodyEdits, type StorySite } from "./story-body-edits.js";
import { TextLines } from "./text-lines.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;
type TransformResult = Awaited<ReturnType<Transform>>;

/** A module between its first transform hook and the compiler of its JSX. */
interface FollowedModule {
  form: ModuleForm;
  /** The authored code, before every transform hook. */
  code: string;
  changes: CodeChange[];
  /** The JSX tags in the result of the running hook, when that is the source transform. */
  sites?: readonly StorySite[] | undefined;
  /** A hook can call the hook of another plugin. Only the outer one changes the module. */
  running: boolean;
}

/** Vite runs every transform hook of one module with one context. */
const modules = new WeakMap<object, FollowedModule>();
const following = new WeakSet<Transform>();

/** Follow the JSX of a module through its transform hooks. */
export function followJsx(
  context: Rollup.TransformPluginContext,
  form: ModuleForm,
  code: string,
): void {
  if (form.jsx)
    modules.set(context, { form, code, changes: [], running: false });
}

/** Give the JSX tags that the running hook of the source transform moved. */
export function placeJsx(
  context: Rollup.TransformPluginContext,
  sites: readonly StorySite[],
): void {
  const module = modules.get(context);
  if (module) module.sites = sites;
}

/** Let the transform hook of each plugin report how it changes a followed module. */
export function reportJsxMoves(plugins: readonly Plugin[]): void {
  for (const plugin of plugins) {
    const { transform } = plugin;
    if (!transform) continue;
    const hook =
      typeof transform === "function" ? transform : transform.handler;
    if (following.has(hook)) continue;
    const viteCompiler = plugin.name === "vite:oxc";
    const handler = new Proxy(hook, {
      apply: (_, context: Rollup.TransformPluginContext, args) =>
        runHook(hook, context, args as Parameters<Transform>, viteCompiler),
    });
    following.add(handler);
    // A hook can be read-only. Its change of a module then has no map.
    if (typeof transform === "function")
      Reflect.set(plugin, "transform", handler);
    else Reflect.set(transform, "handler", handler);
  }
}

function runHook(
  hook: Transform,
  context: Rollup.TransformPluginContext,
  args: Parameters<Transform>,
  viteCompiler: boolean,
): ReturnType<Transform> {
  const module = modules.get(context);
  if (!module || module.running) return Reflect.apply(hook, context, args);
  module.running = true;
  const finish = (result: TransformResult) => {
    module.running = false;
    return followed(context, module, args[0], result, viteCompiler);
  };
  const result = Reflect.apply(hook, context, args);
  // A project can call a hook itself and need its result at once.
  return result && typeof result === "object" && "then" in result
    ? result.then(finish)
    : finish(result);
}

function followed(
  context: Rollup.TransformPluginContext,
  module: FollowedModule,
  before: string,
  result: TransformResult,
  viteCompiler: boolean,
): TransformResult {
  const { changes, form, sites: transformed } = module;
  delete module.sites;
  const known = changes.at(-1)?.after ?? module.code;
  const { code: output, map } =
    typeof result === "string" ? { code: result } : (result ?? {});
  const after = output?.toString() ?? before;
  let sites: StorySite[] = [];
  let namesModule = false;
  const missed = { before: known, after: before };
  if (before === known || !compiledTags(missed, form, false)) {
    if (before !== known) changes.push(missed);
    const change = { before, after, map, sites: transformed };
    if (after === before && !(map && swapsTags(change, form.file)))
      return result;
    const compiled = compiledTags(change, form, viteCompiler);
    if (!compiled) {
      changes.push(change);
      return result;
    }
    // The source transform registers the tags that only it moved.
    if (!compiled.moved && changes.every(({ sites }) => sites)) {
      modules.delete(context);
      return result;
    }
    sites = authoredSites(module, before, compiled.tags);
    namesModule = viteCompiler;
  }
  modules.delete(context);
  const insertions = siteInsertions(after, form, sites, namesModule);
  if (!insertions) return result;
  const text = new StoryBodyEdits(after, []);
  for (const { start, text: added } of insertions) text.insert(start, added);
  const { code, edits } = text.finish();
  if (!result || typeof result === "string") return code;
  if (!map) return { ...result, code };
  return { ...result, code, map: insertedMap(map, after, edits) };
}

/** The authored positions of the compiled tags that have a proven place in the authored code. */
function authoredSites(
  { form, code, changes }: FollowedModule,
  compiled: string,
  named: readonly CompiledTag[],
): StorySite[] {
  const tags = jsxTags(compiled);
  const origins = changes.reduceRight<(Tag | undefined)[]>(
    (places, change) => originalTags(change, form.file, places),
    tags,
  );
  const places = new Map(
    tags.map(({ offset }, index) => [offset, origins[index]?.offset]),
  );
  const lines = new TextLines(code);
  const found = new Map<string, StorySite | undefined>();
  for (const { line, column, tag } of named) {
    const key = `${line}:${column}`;
    const offset = tag && places.get(tag.offset);
    let site: StorySite | undefined;
    if (offset !== undefined) {
      const [atLine, atColumn] = lines.position(offset);
      site = [line, column, atColumn + 1, atLine + 1];
    }
    const other = found.get(key);
    // Two tags with one name have no single authored position.
    const same = other?.[2] === site?.[2] && other?.[3] === site?.[3];
    found.set(key, !found.has(key) || same ? site : undefined);
  }
  return [...found.values()].filter((site) => site !== undefined);
}
