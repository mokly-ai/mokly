import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { Stats } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

import type { ViteBaseEnv } from "../generated/sidecar/ViteBaseEnv.js";
import type { ViteEnvInput } from "../generated/sidecar/ViteEnvInput.js";

import { missingFile } from "./file-digests.js";
import { loopedLink } from "./looped-links.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { filename, options } from "./postcss-read-options.js";
import { metadataPath } from "./resolution-inputs.js";
import { ViteBaseEnv as BaseEnv } from "./vite-base-env.js";
import type { EnvSelection } from "./vite-base-env.js";
import { setupCandidate } from "./vite-setup-input.js";
import type { SetupRecord } from "./vite-setup-record.js";

export function envFiles(mode: string, directory: string | false): string[] {
  return directory === false
    ? []
    : [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`].map((file) =>
        path.join(directory, file),
      );
}

/** The state of one candidate, which every read of one setup load gets. */
interface Observation extends EnvSelection {
  candidate: string;
  stat: Stats | undefined;
  bytes: Buffer | undefined;
}

const active = new AsyncLocalStorage<ViteEnv>();
const stat = fs.statSync;
const read = fs.readFileSync;
const exists = fs.existsSync;
let installed = false;

/** Serve one snapshot per dotenv candidate to the config and Vite's env loader. */
export class ViteEnv {
  private readonly base: BaseEnv | undefined;
  private readonly names: Set<string>;
  private readonly observations = new Map<string, Observation>();
  private storybookNames: Set<string> | undefined;
  private dotenvDirectory: string | undefined;
  private reading = false;

  constructor(
    base: ViteBaseEnv | undefined,
    private readonly paths: ModulePaths,
    mode: string,
    private readonly record: SetupRecord,
  ) {
    this.base = base && new BaseEnv(base, paths.sourceRoot);
    this.names = new Set(envFiles(mode, ""));
  }

  async run<T>(run: () => Promise<T>): Promise<T> {
    installHooks();
    this.reading = true;
    try {
      return await active.run(this, run);
    } finally {
      this.reading = false;
      this.observations.clear();
    }
  }

  async storybook<T>(directory: string, mode: string, run: () => Promise<T>) {
    this.storybookNames = new Set(
      envFiles(process.env.NODE_ENV || "production", ""),
    );
    for (const file of envFiles(mode, directory))
      this.record.storybookEnv.add(file);
    try {
      return await run();
    } finally {
      this.storybookNames = undefined;
    }
  }

  /** Storybook's loader names one root for each folder, so its reads move here. */
  async storybookDotenv<T>(directory: string, load: () => Promise<T>) {
    this.dotenvDirectory = directory;
    try {
      return await load();
    } finally {
      this.dotenvDirectory = undefined;
    }
  }

  observation(request: unknown, existsProbe = false): Observation | undefined {
    if (!this.reading) return;
    const requested = filename(request);
    const name = requested && path.basename(requested);
    const candidate =
      name && this.dotenvDirectory && this.storybookNames?.has(name)
        ? path.join(this.dotenvDirectory, name)
        : requested;
    if (
      !candidate ||
      !name ||
      !(
        this.storybookNames?.has(name) ||
        ((this.storybookNames || !existsProbe) && this.names.has(name))
      ) ||
      (this.repositoryPath(candidate) === undefined &&
        !this.paths.dependencyDirectory(candidate))
    )
      return;
    if (this.storybookNames) this.record.storybookEnv.add(candidate);
    const prior = this.observations.get(candidate);
    if (prior) return prior;
    const selected = this.select(candidate);
    const { file } = selected;
    const stat = file === null ? undefined : dotenvStat(file);
    const present = file !== null && stat?.isFile();
    const bytes = present ? dotenvBytes(file) : undefined;
    const observed = { ...selected, candidate, stat, bytes };
    this.observations.set(candidate, observed);
    if (bytes || !present)
      this.record.envRead(candidate, {
        ...selected,
        name: this.repositoryPath(candidate) ?? candidate,
        digest: bytes ? createHash("sha256").update(bytes).digest("hex") : null,
      });
    return observed;
  }

  /** On the base side, a path into the working checkout is a repository path too. */
  private repositoryPath(candidate: string): string | undefined {
    const root = this.paths.sourceRoot;
    if (inside(root, candidate)) return logical(root, candidate);
    return this.base?.workingName(candidate);
  }

  private select(candidate: string): EnvSelection {
    const name = this.repositoryPath(candidate);
    return this.base && name !== undefined
      ? this.base.select(name)
      : { file: candidate, working: false };
  }

  async snapshot(files: readonly string[]): Promise<Map<string, ViteEnvInput>> {
    const required = new Set(files);
    const candidates = new Set([...files, ...this.record.env.keys()]);
    return new Map(
      await Promise.all(
        [...candidates].map(async (candidate) => {
          const { file, working } = this.select(candidate);
          const name =
            this.repositoryPath(candidate) ??
            this.paths.metadataName(await metadataPath(this.paths, candidate));
          const digest =
            file === null ? null : (await setupCandidate(name, file)).digest;
          return [
            candidate,
            {
              name,
              file,
              digest,
              working,
              render: required.has(candidate),
            },
          ] as const;
        }),
      ),
    );
  }
}

function installHooks(): void {
  if (installed) return;
  installed = true;
  fs.existsSync = (file) => {
    const observation = active.getStore()?.observation(file, true);
    return observation ? observation.stat !== undefined : exists(file);
  };
  Object.defineProperty(fs, "statSync", {
    value: (...args: unknown[]): unknown => {
      const observation = active.getStore()?.observation(args[0]);
      if (!observation) return Reflect.apply(stat, fs, args);
      const settings = args[1];
      if (
        settings &&
        typeof settings === "object" &&
        "bigint" in settings &&
        settings.bigint &&
        observation.file !== null
      )
        return Reflect.apply(stat, fs, [observation.file, ...args.slice(1)]);
      if (
        observation.stat ||
        (settings &&
          typeof settings === "object" &&
          "throwIfNoEntry" in settings &&
          settings.throwIfNoEntry === false)
      )
        return observation.stat;
      throw absent(observation.file ?? observation.candidate);
    },
  });
  Object.defineProperty(fs, "readFileSync", {
    value: (...args: unknown[]): unknown => {
      const observation = active.getStore()?.observation(args[0]);
      if (!observation) return Reflect.apply(read, fs, args);
      if (observation.file === null) throw absent(observation.candidate);
      const selected = snapshotOptions(args[1]);
      if (!selected || (observation.stat && !observation.stat.isFile()))
        return Reflect.apply(read, fs, [observation.file, ...args.slice(1)]);
      if (!observation.stat) throw absent(observation.file);
      if (!observation.bytes)
        return Reflect.apply(read, fs, [observation.file, ...args.slice(1)]);
      return selected.encoding
        ? observation.bytes.toString(selected.encoding)
        : Buffer.from(observation.bytes);
    },
  });
  syncBuiltinESMExports();
}

/** Only Node knows the result of a read with another flag or option. */
function snapshotOptions(value: unknown) {
  const selected = options(value);
  const raw = selected?.raw;
  if (!raw || typeof raw !== "object") return selected;
  const ordinary = Object.entries(raw).every(
    ([name, option]) =>
      name === "encoding" ||
      (name === "flag" && (option === undefined || option === "r")),
  );
  return ordinary ? selected : undefined;
}

function absent(file: string): Error {
  return Object.assign(
    new Error(`ENOENT: no such file or directory, '${file}'`),
    {
      code: "ENOENT",
      path: file,
    },
  );
}

/** The native read of the loader reports a file that Mokly cannot read. */
function dotenvBytes(file: string): Buffer | undefined {
  try {
    return read(file);
  } catch {
    return;
  }
}

function dotenvStat(file: string): Stats | undefined {
  try {
    return stat(file, { throwIfNoEntry: false });
  } catch (error) {
    if (missingFile(error) || loopedLink(file)) return;
    throw error;
  }
}
