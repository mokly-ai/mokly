import { build } from "esbuild";

import type { BundleReply } from "../generated/sidecar/BundleReply.js";
import type { CaptureHint } from "../generated/sidecar/CaptureHint.js";
import type { Operation } from "../generated/sidecar/Operation.js";
import type { Request } from "../generated/sidecar/Request.js";

import { splitBundleRequest } from "./bundle-request.js";
import { bundle } from "./bundle.js";
import type { Generation } from "./bundle.js";
import { CaptureDurability } from "./capture-durability.js";
import { bundleResult, restore, reuse, restoredResult } from "./compiled.js";
import { describe } from "./describe.js";
import { SidecarError, detail, protocol } from "./errors.js";
import { KeptContext } from "./kept-context.js";
import { observeLateLoads } from "./late-preload-loads.js";
import { watchMainFolders } from "./load-storybook-main.js";
import { unmeasured } from "./measurements.js";
import type { Measurements } from "./measurements.js";
import { renderPage } from "./page-render.js";
import { PostcssWorkers } from "./postcss.js";
import { checkRecipeSize } from "./recipe-size.js";
import { render } from "./render.js";
import { withStorybookIds } from "./stories.js";
import { refuseLateLoaders } from "./story-loaders.js";
import { renderStory } from "./story-render.js";
import { withStorybookIo } from "./storybook-load.js";
import { readStorybook } from "./storybook-main.js";
import { ViteCompiler } from "./vite-compiler.js";
import { evaluateVite } from "./vite-evaluate.js";
import { mappedPaths } from "./vite-node-loads.js";
import { withViteNodePeers } from "./vite-node-peers.js";
import { baseRender, withRepositoryLoads } from "./vite-render-loads.js";
import { withViteRequestEnvironment } from "./vite-setup-environment.js";

type RenderRequest = Extract<Request, { method: `render${string}` }>;

function renderRequest(generation: Generation, request: RenderRequest) {
  switch (request.method) {
    case "renderScreen":
      return render(generation, "screen", request.params);
    case "renderComponent":
      return render(generation, "component", request.params);
    case "renderStory":
      return renderStory(generation, request.params);
    case "renderPage":
      return renderPage(generation, request.params.handle);
  }
}

export class Session {
  private hello = false;
  private capture: CaptureHint | undefined;
  private generations = new Map<string, Generation>();
  private restored = new WeakSet<Generation>();
  private workers: PostcssWorkers;
  private vite: ViteCompiler;

  constructor(
    private readonly version: string,
    diagnostic: (message: string) => void,
    private readonly compile: typeof build = build,
    private readonly operation: (operation: Operation) => void = () => {},
    private readonly measurements: Measurements = unmeasured,
    phase: (line: string) => void = () => {},
    workers?: PostcssWorkers,
    private readonly checkSize = checkRecipeSize,
    private readonly kept = new KeptContext(),
  ) {
    this.workers =
      workers ?? new PostcssWorkers(diagnostic, operation, undefined, phase);
    this.vite = new ViteCompiler(phase);
  }

  private counted(compile: typeof build): typeof build {
    return (options) => {
      this.operation("esbuild");
      return compile(options);
    };
  }

  async call(request: Request): Promise<unknown> {
    try {
      const generation =
        "generation" in request.params
          ? this.generations.get(request.params.generation)
          : undefined;
      if (generation && !generation.compiled.vite)
        observeLateLoads(generation.params.sourceRoot);
      const run = () =>
        withStorybookIo(() =>
          withViteNodePeers(generation, () => this.dispatch(request)),
        );
      const usesVite =
        request.method === "transformViteCss" ||
        (request.method === "bundle" && request.params.vite) ||
        (request.method === "restoreGeneration" &&
          request.params.compiled.vite) ||
        generation?.compiled.vite;
      return await (usesVite ? withViteRequestEnvironment(run) : run());
    } catch (error) {
      if (error instanceof SidecarError) throw error;
      const rendering = request.method.startsWith("render");
      const sources =
        "generation" in request.params
          ? this.generations
              .get(request.params.generation)
              ?.params.entryFiles.join(", ")
          : request.method;
      throw new SidecarError(
        rendering ? "render-failed" : "bundle-failed",
        `${sources}: ${detail(error)}`,
      );
    }
  }

  private async dispatch(request: Request): Promise<unknown> {
    if (!this.hello) {
      if (request.method !== "hello")
        protocol("hello must be the first request");
      this.hello = true;
      this.capture = request.params.capture;
      return { version: this.version };
    }
    if (request.method === "hello") protocol("hello already completed");
    switch (request.method) {
      case "readStorybook":
        watchMainFolders(request.params.mainFolders);
        return readStorybook(request.params);
      case "bundle": {
        const { params, capture, preparation, ...rest } = splitBundleRequest(
          request.params,
        );
        const writes = rest.expectedWrites;
        watchMainFolders(rest.mainFolders);
        try {
          let source: Generation | undefined;
          let readStates: Record<string, string> | undefined;
          const previous = await reuse(
            this.generations.values(),
            params,
            capture,
            (candidate, states) => {
              source = candidate;
              readStates = states;
            },
          );
          const evidence = previous?.compiled.reuseEvidence;
          if (!previous && params.vite) this.operation("vite");
          const { generation, result } = previous
            ? {
                generation: previous,
                result: bundleResult(
                  previous,
                  { readStates, reused: true },
                  undefined,
                  this.checkSize,
                ),
              }
            : params.vite
              ? await this.vite.bundle(params, this.compile, capture, writes)
              : await bundle(
                  params,
                  this.counted(this.compile),
                  this.measurements,
                  capture === "full" && this.capture
                    ? new CaptureDurability(this.capture)
                    : undefined,
                  capture,
                  rest.plan,
                  this.counted((options) => this.kept.compile(options)),
                );
          const reply: BundleReply =
            source &&
            this.restored.has(source) &&
            result.compiled.reuseEvidence === evidence &&
            result.plan === undefined
              ? restoredResult(source, result)
              : result;
          this.generations.set(generation.id, generation);
          this.restored.delete(generation);
          return reply;
        } catch (error) {
          if (preparation)
            await this.workers.dispose(preparation.context).catch(() => {});
          throw error;
        } finally {
          if (rest.endService && !params.vite) await this.kept.endIdleService();
        }
      }
      case "restoreGeneration": {
        const { generation, params, compiled, modules } = request.params;
        if (!this.generations.has(generation)) {
          const installed = restore(params, compiled, modules, generation);
          this.generations.set(generation, installed);
          this.restored.add(installed);
        }
        return null;
      }
      case "describe": {
        refuseLateLoaders();
        const { generation: id, storybookEntries } = request.params;
        const generation = this.generation(id);
        await evaluateVite(generation);
        return withStorybookIds(
          generation,
          await describe(generation),
          storybookEntries,
        );
      }
      case "cssModules": {
        const generation = this.generation(request.params.generation);
        generation.maps = Object.fromEntries(
          Object.entries(request.params.classMaps).map(([file, map]) => [
            file,
            Object.fromEntries(Object.entries(map)),
          ]),
        );
        generation.viteNamedExports = request.params.namedExports;
        generation.viteGraphMaps = request.params.folderGraphs;
        return null;
      }
      case "bindings": {
        const generation = this.generation(request.params.generation);
        generation.bindings = request.params.entries;
        generation.storyComponents.bind(request.params.entries);
        for (const registration of generation.registrations.values())
          Object.assign(
            registration,
            request.params.entries[registration.handle],
          );
        return null;
      }
      case "renderScreen":
      case "renderComponent":
      case "renderStory":
      case "renderPage": {
        refuseLateLoaders();
        const generation = this.generation(request.params.generation);
        await evaluateVite(generation);
        const handle =
          request.method === "renderStory"
            ? request.params.storyId
            : request.params.handle;
        const paths = generation.compiled.vite && mappedPaths(generation);
        if (paths)
          return baseRender(paths, generation, handle, async () =>
            withRepositoryLoads(
              generation,
              handle,
              await renderRequest(generation, request),
            ),
          );
        return withRepositoryLoads(
          generation,
          handle,
          await renderRequest(generation, request),
        );
      }
      case "processCss":
        return this.workers.process(request.params);
      case "transformViteCss":
        return this.vite.stylesheet(request.params, this.compile);
      case "dispose":
        this.generations.delete(request.params.generation);
        return null;
      case "prepareContext":
        this.workers.prepare(request.params);
        return null;
      case "disposeContext":
        await this.workers.dispose(request.params.context);
        return null;
      case "shutdown":
        await this.vite.dispose();
        await this.kept.dispose();
        await this.workers.dispose();
        this.generations.clear();
        return null;
    }
  }

  async dispose(): Promise<void> {
    await this.vite.dispose();
    this.generations.clear();
    await this.kept.dispose();
    await this.workers.dispose();
  }

  private generation(id: string): Generation {
    return this.generations.get(id)!;
  }
}
