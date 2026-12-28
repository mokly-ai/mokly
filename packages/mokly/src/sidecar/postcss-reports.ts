import { realpathSync } from "node:fs";
import path from "node:path";

import type { Message } from "postcss";

import type { Dependency } from "../generated/sidecar/Dependency.js";

import { LOOKUPS_LIMIT } from "./failed-lookups.js";
import { inside } from "./path-scope.js";

/** What the plugins of one PostCSS run reported in their messages. */
export class PostcssReports {
  private readonly aliases = new Map<string, boolean>();

  constructor(
    readonly messages: readonly Message[],
    private readonly root: string,
    private readonly stylesheet: string,
  ) {}

  /** PostCSS keeps the messages of a failed run only in the untyped `result` of its lazy result. */
  static partial(
    run: object,
    root: string,
    stylesheet: string,
  ): PostcssReports {
    const { result } = run as { result?: { messages?: Message[] } };
    return new PostcssReports(result?.messages ?? [], root, stylesheet);
  }

  /** The file or the folder of `message`, or nothing when the message is invalid. */
  dependency({
    type,
    file,
    dir,
    plugin,
    glob,
  }: Message): Dependency | undefined {
    const reported: unknown = type === "dependency" ? file : dir;
    if (
      typeof reported !== "string" ||
      !reported ||
      (glob !== undefined && typeof glob !== "string")
    )
      return undefined;
    return {
      kind: type === "dependency" ? "file" : "directory",
      path: this.dependencyPath(reported),
      ...(type === "dependency" ? { source: "plugin" } : {}),
      ...(typeof plugin === "string" ? { plugin } : {}),
      ...(typeof glob === "string" ? { glob } : {}),
    };
  }

  /** The absolute path of each file and folder that a plugin reported. */
  files(): string[] {
    return this.messages.flatMap(({ type, file, dir }) => {
      const reported: unknown =
        type === "dependency" ? file : type === "dir-dependency" ? dir : "";
      return typeof reported === "string" && reported
        ? [
            path.resolve(
              path.dirname(this.stylesheet),
              this.dependencyPath(reported),
            ),
          ]
        : [];
    });
  }

  /** Each valid folder report of a failed run, once, up to the size that one failure can send. */
  folders(): Dependency[] {
    const folders = new Map<string, Dependency>();
    let bytes = 0;
    for (const message of this.messages) {
      const folder =
        message.type === "dir-dependency" && this.dependency(message);
      if (!folder) continue;
      const key = JSON.stringify(folder);
      if (folders.has(key)) continue;
      bytes += Buffer.byteLength(key);
      if (bytes > LOOKUPS_LIMIT) break;
      folders.set(key, folder);
    }
    return [...folders.values()];
  }

  /** Rebase a report through an alternate checkout name and keep links below it. */
  private dependencyPath(reported: string): string {
    const { aliases, root } = this;
    if (!path.isAbsolute(reported)) return reported;
    if (inside(root, reported))
      return path.join(root, path.relative(root, reported));

    const absolute = path.resolve(reported);
    for (let candidate = absolute; ;) {
      let matches = aliases.get(candidate);
      if (matches === undefined) {
        try {
          matches = realpathSync.native(candidate) === root;
        } catch {
          matches = false;
        }
        aliases.set(candidate, matches);
      }
      if (matches) return path.join(root, path.relative(candidate, absolute));
      const parent = path.dirname(candidate);
      if (parent === candidate) return reported;
      candidate = parent;
    }
  }
}
