import { statSync } from "node:fs";

import type { DevEnvironment, Plugin, Rollup } from "vite";

import { canonicalCandidate } from "./resolution-inputs.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import type { ViteCandidate } from "./vite-search-plan.js";
import { viteFile } from "./vite-urls.js";

type ResolveOptions = Parameters<Rollup.PluginContext["resolve"]>[2];
type CustomOptions = NonNullable<ResolveOptions>["custom"];

interface ResolveRequest {
  source: string;
  target: string;
  candidate: string;
  importer: string | undefined;
}

export type ViteResolve = (
  request: ResolveRequest,
) => Promise<Rollup.PartialResolvedId | null>;

export interface ViteResolution {
  resolved: Rollup.PartialResolvedId;
  importer: string;
  source: string;
  reached?: string | undefined;
}

/**
 * The failures of a search through candidates. A result that gave its place can
 * still answer, so a failure after it waits for the end of the search.
 */
export class SearchFailures {
  private refused = false;
  private failure: unknown;

  refuses(refused: boolean): boolean {
    this.refused ||= refused;
    return refused;
  }

  readonly hold = (error: unknown): null => {
    if (!this.refused) throw error;
    this.failure ??= error;
    return null;
  };

  end(): void {
    if (this.failure) throw this.failure;
  }
}

interface DelegatedRequest extends ResolveRequest {
  origin: ResolveRequest;
  /** The request whose plugin asked for this one. */
  outer: DelegatedRequest | undefined;
  kind: NonNullable<ResolveOptions>["kind"];
}

const reached = new WeakMap<ResolveRequest, string>();
const delegated = new WeakMap<object, DelegatedRequest>();
const kindForwarding = new WeakSet<DevEnvironment["pluginContainer"]>();

function delegatedRequest(
  source: string,
  importer: string | undefined,
  custom: CustomOptions,
): DelegatedRequest | undefined {
  const request = custom && delegated.get(custom);
  if (
    request &&
    importer === request.candidate &&
    (source === request.source || source === request.target)
  )
    return request;
}

/** Record the names that reach the lookup of Vite. It runs after each other `pre` plugin. */
export function viteReachedNames(): Plugin {
  return {
    name: "mokly-reached",
    enforce: "pre",
    resolveId(source, _importer, { custom }) {
      let request = custom && delegated.get(custom);
      for (; request; request = request.outer)
        reached.set(request.origin, source);
    },
  };
}

/**
 * The last name of a request that reached the lookup of Vite. A plugin or an alias before it
 * can replace the name, or answer without the lookup.
 */
export function reachedName(request: ResolveRequest): string | undefined {
  return reached.get(request);
}

/**
 * Whether the plan keeps the result `selected` of a request. The own package of an
 * importer gives its place only for a file that Vite finds alone. A plugin can
 * ask for the lookup and then choose another file.
 */
export async function keepsResult(
  request: ResolveRequest,
  keeps: ViteCandidate["keeps"],
  selected: CanonicalCandidate,
  alone: ViteResolve,
): Promise<boolean> {
  if (keeps(() => selected.file, reachedName(request) ?? "")) return true;
  if (!keeps(() => selected.file, "")) return false;
  const found = await alone(request).catch(() => null);
  const file = found && viteFile(found.id);
  return !file || (await canonicalCandidate(file)).file !== selected.file;
}

/** An alias can forward the same request with its replacement as the id. */
export function delegatedViteResolve(
  source: string,
  importer: string | undefined,
  custom: CustomOptions,
): boolean {
  return delegatedRequest(source, importer, custom) !== undefined;
}

function resolveOptions(request: ResolveRequest, incoming?: ResolveOptions) {
  const prior: unknown = incoming?.custom?.mokly;
  const mokly = prior && typeof prior === "object" ? prior : {};
  const importer =
    "importer" in mokly && typeof mokly.importer === "string"
      ? mokly.importer
      : request.importer;
  const custom = { ...incoming?.custom, mokly: { ...mokly, importer } };
  delegated.set(custom, {
    ...request,
    kind: incoming?.kind,
    origin: request,
    outer: incoming?.custom && delegated.get(incoming.custom),
  });
  return { ...incoming, custom };
}

/** Keep Vite's active skip history when a plugin starts the lookup. */
export function viteHookResolver(
  context: Pick<Rollup.PluginContext, "resolve" | "environment">,
  options: ResolveOptions,
): ViteResolve {
  if (options?.kind !== undefined && context.environment.mode === "dev")
    forwardResolveKind(context.environment);
  return (request) =>
    context.resolve(
      request.source,
      request.candidate,
      resolveOptions(request, options),
    );
}

/** Vite 8's dev context drops kind when it forwards to the container. */
function forwardResolveKind(environment: DevEnvironment): void {
  const container = environment.pluginContainer;
  if (kindForwarding.has(container)) return;
  kindForwarding.add(container);
  const resolveId = container.resolveId.bind(container);
  container.resolveId = (source, importer, options, ...rest) => {
    const kind = delegatedRequest(source, importer, options?.custom)?.kind;
    return resolveId(
      source,
      importer,
      kind !== undefined && options?.kind === undefined
        ? { ...options, kind }
        : options,
      ...rest,
    );
  };
}

/** Only skip the first hook for this call. Nested requests have their own ids. */
export function viteContainerResolver(
  environment: DevEnvironment,
): ViteResolve {
  const first = environment.plugins.find(({ name }) => name === "mokly-first");
  return (request) =>
    environment.pluginContainer.resolveId(request.source, request.candidate, {
      custom: resolveOptions(request).custom,
      skipCalls: first
        ? [{ id: request.source, importer: request.candidate, plugin: first }]
        : [],
    });
}

/**
 * Ask Vite for the file that Node loads. With `root`, Vite takes a deduped
 * package from that root instead of the root of its setup. Vite keeps each file
 * that it found in a package, so a setup of an earlier request can give a file
 * that is gone. Such a setup passes `gone`, because only a fresh worker then
 * finds the next file.
 */
export function viteRootedFetch(
  environment: DevEnvironment,
  gone?: () => never,
) {
  return async (source: string, importer: string, root?: string) => {
    const rooted: DevEnvironment = root
      ? Object.create(environment, {
          config: { value: { ...environment.config, root } },
        })
      : environment;
    const result = await rooted.fetchModule(source, importer, {
      cached: false,
    });
    const file = "externalize" in result && viteFile(result.externalize);
    // The `exports` of a package can name a file with a query.
    if (gone && file && !isFile(file) && !isFile(file.replace(/[?#].*$/, "")))
      gone();
    return result;
  };
}

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}
