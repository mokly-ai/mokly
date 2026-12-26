import type { Plugin, Rollup } from "vite";

import { uniqueName, type ModuleForm } from "./module-edits.js";
import {
  originalTags,
  TextLines,
  type CodeChange,
  type Tag,
} from "./moved-positions.js";
import type { EditedModule, StorySite } from "./story-body-edits.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;

/** A module between the source transform and the compiler of its JSX. */
interface FollowedModule {
  form: ModuleForm;
  /** The code that the source transform gave to the later plugins. */
  code: string;
  /** The JSX tags in `code`, when the source transform moved them. */
  sites: readonly StorySite[] | undefined;
  changes: readonly CodeChange[];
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
  modules.set(context, { form, code, sites, changes: [] });
}

/** Let the transform hook of each plugin report how it changes a followed module. */
export function reportJsxMoves(plugins: readonly Plugin[]): void {
  for (const plugin of plugins) {
    const { transform } = plugin;
    if (!transform) continue;
    const hook =
      typeof transform === "function" ? transform : transform.handler;
    if (following.has(hook)) continue;
    const handler: Transform = function (...args) {
      const module = modules.get(this);
      if (!module) return hook.apply(this, args);
      return followed(this, module, args[0], () => hook.apply(this, args));
    };
    following.add(handler);
    // A plugin object can be read-only. Its change of a module then has no map.
    Reflect.set(
      plugin,
      "transform",
      typeof transform === "function" ? handler : { ...transform, handler },
    );
  }
}

async function followed(
  context: Rollup.TransformPluginContext,
  module: FollowedModule,
  before: string,
  run: () => ReturnType<Transform>,
): Promise<Awaited<ReturnType<Transform>>> {
  const known = module.changes.at(-1)?.after ?? module.code;
  const changes =
    before === known
      ? module.changes
      : [...module.changes, { before: known, after: before }];
  const result = await run();
  if (!result || !modules.has(context)) return result;
  const after = typeof result === "string" ? result : result.code?.toString();
  if (after === undefined || after === before) return result;
  if (developmentCalls(after) <= developmentCalls(before)) {
    const map = typeof result === "string" ? undefined : result.map;
    module.changes = [...changes, { before, after, map }];
    return result;
  }
  // This plugin compiled the JSX, so its call sites name positions in `before`.
  modules.delete(context);
  if (!changes.length) return result;
  const code = registerSites(after, module.form, movedSites(module, changes));
  return typeof result === "string" ? code : { ...result, code };
}

function developmentCalls(code: string): number {
  return code.split("jsxDEV").length;
}

/** The JSX tags of the last code that still have a known place in the authored code. */
function movedSites(
  { form, code, sites }: FollowedModule,
  changes: readonly CodeChange[],
): StorySite[] {
  const compiled = changes.at(-1)!.after;
  const tags = Array.from(
    compiled.matchAll(/<[\p{ID_Start}$_][\p{ID_Continue}$.:-]*/gu),
    ({ 0: tag, index }): Tag => ({ offset: index, length: tag.length }),
  );
  const origins = changes.reduceRight<(Tag | undefined)[]>(
    (places, change) => originalTags(change, form.file, places),
    tags,
  );
  const from = new TextLines(compiled);
  const to = new TextLines(code);
  const authored =
    sites &&
    new Map(sites.map((site) => [`${site[0]}:${site[1]}`, site] as const));
  return tags.flatMap(({ offset }, index) => {
    const origin = origins[index];
    if (!origin) return [];
    const [line, column] = to.position(origin.offset);
    const site: StorySite | undefined = authored
      ? authored.get(`${line + 1}:${column + 1}`)
      : [line + 1, column + 1, column + 1];
    if (!site) return [];
    const [compiledLine, compiledColumn] = from.position(offset);
    return [[compiledLine + 1, compiledColumn + 1, site[2], site[0]]];
  });
}

/** Register call sites before the first statement of a compiled module. */
function registerSites(
  code: string,
  { file, siteName }: ModuleForm,
  sites: readonly StorySite[],
): string {
  const helper = uniqueName(code, "__moklyMoved");
  // A hashbang, comments, and directives stay first.
  const start =
    /^(?:#!.*)?(?:\s|\/\/.*|\/\*[^]*?\*\/|"use [^"\n]*";?|'use [^'\n]*';?)*/u.exec(
      code,
    )![0].length;
  const args = [siteName, sites, file].map((value) => JSON.stringify(value));
  return `${code.slice(0, start)};import {moklyStory as ${helper}} from "react/jsx-dev-runtime";${helper}.jsxSites.add(${args.join(",")});${code.slice(start)}`;
}
