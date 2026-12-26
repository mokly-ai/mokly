import type { Plugin, Rollup } from "vite";

import { insertedMap, type CodeChange } from "./change-maps.js";
import {
  compiledTags,
  siteRegistration,
  type CompiledTag,
} from "./compiled-jsx.js";
import type { ModuleForm } from "./module-edits.js";
import { jsxTags, originalTags, type Tag } from "./moved-positions.js";
import type { EditedModule, StorySite } from "./story-body-edits.js";
import { TextLines } from "./text-lines.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;
type TransformResult = Awaited<ReturnType<Transform>>;

/** A module between the source transform and the compiler of its JSX. */
interface FollowedModule {
  form: ModuleForm;
  /** The code that the source transform gave to the later plugins. */
  code: string;
  /** The JSX tags in `code`, when the source transform moved them. */
  sites: readonly StorySite[] | undefined;
  changes: CodeChange[];
  /** A hook can call the hook of another plugin. Only the outer one changes the module. */
  running: boolean;
}

/** Vite runs every transform hook of one module with one context. */
const modules = new WeakMap<object, FollowedModule>();
const following = new WeakSet<Transform>();

/** Follow the JSX of a module through the plugins that run after the source transform. */
export function followJsx(
  context: Rollup.TransformPluginContext,
  form: ModuleForm,
  source: string,
  edited: EditedModule | undefined,
): void {
  if (!form.jsx) return;
  const { code, sites } = edited ?? { code: source, sites: undefined };
  modules.set(context, { form, code, sites, changes: [], running: false });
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
  const { changes, form } = module;
  const known = changes.at(-1)?.after ?? module.code;
  const { code: output, map } =
    typeof result === "string" ? { code: result } : (result ?? {});
  const after = output?.toString() ?? before;
  let sites: StorySite[] = [];
  const missed = { before: known, after: before };
  if (before === known || !compiledTags(missed, form, false)) {
    if (before !== known) changes.push(missed);
    if (after === before) return result;
    const change = { before, after, map };
    const compiled = compiledTags(change, form, viteCompiler);
    if (!compiled) {
      changes.push(change);
      return result;
    }
    if (!compiled.moved && !changes.length) {
      modules.delete(context);
      return result;
    }
    sites = authoredSites(module, before, compiled.tags);
  }
  modules.delete(context);
  const registration = siteRegistration(after, form, sites);
  if (!registration) return result;
  const { start, text } = registration;
  const code = `${after.slice(0, start)}${text}${after.slice(start)}`;
  if (!result || typeof result === "string") return code;
  if (!map) return { ...result, code };
  const position = new TextLines(after).position(start);
  return { ...result, code, map: insertedMap(map, position, text.length) };
}

/** The authored positions of the compiled tags that have a proven place in the authored code. */
function authoredSites(
  { form, code, sites, changes }: FollowedModule,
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
  const authored =
    sites &&
    new Map(sites.map((site) => [`${site[0]}:${site[1]}`, site] as const));
  const found = new Map<string, StorySite | undefined>();
  for (const { line, column, tag } of named) {
    const key = `${line}:${column}`;
    const offset = tag && places.get(tag.offset);
    let site: StorySite | undefined;
    if (offset !== undefined) {
      const [atLine, atColumn] = lines.position(offset);
      const place = authored
        ? authored.get(`${atLine + 1}:${atColumn + 1}`)
        : ([atLine + 1, atColumn + 1, atColumn + 1] satisfies StorySite);
      if (place) site = [line, column, place[2], place[0]];
    }
    const other = found.get(key);
    // Two tags with one name have no single authored position.
    const same = other?.[2] === site?.[2] && other?.[3] === site?.[3];
    found.set(key, !found.has(key) || same ? site : undefined);
  }
  return [...found.values()].filter((site) => site !== undefined);
}
