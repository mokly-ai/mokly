import type { MainLoad } from "../generated/sidecar/MainLoad.js";

import { SidecarError } from "./errors.js";
import type { MainField, MainResults } from "./load-storybook-main.js";
import type { PathContent } from "./storybook-main-folders.js";
import { encodeFrame } from "./transport.js";

/** What the worker of one `main.*` load tells its parent, at the time that it happens. */
export type MainMessage<Field extends MainField = MainField> =
  /** A module, a lookup, or a file that the load opened for reading. */
  | { kind: "input"; file: string; digest: string | null }
  /** The names of one file that the load read whole. */
  | { kind: "read"; files: string[]; digest: string }
  /** A path that the load changes, and its path behind the links at that time. */
  | { kind: "write"; files: string[] }
  /** What a path held before the load first changed it. */
  | { kind: "found"; contents: ReadonlyMap<string, PathContent> }
  /** What a path holds directly after a call that changed it or a folder above it. */
  | { kind: "left"; contents: ReadonlyMap<string, PathContent> }
  /**
   * The first process or thread of the load is about to start. The worker waits until the parent
   * looked at the folders of the source roots and wrote into `done`.
   */
  | { kind: "walk"; done: Int32Array }
  /** The load started or ended a process or a thread, which can write files too. */
  | { kind: "helper"; running: boolean }
  | { kind: "result"; result: Omit<MainResults[Field], "inputs"> };

/**
 * The frame that tells the core about `load`. A process can change more paths than one frame holds.
 * Then the frame names only the reads, and Serve takes each change as an edit.
 */
export function mainLoadFrame(load: MainLoad, limit?: number): string {
  const frame = (params: MainLoad) =>
    encodeFrame({ event: "mainLoad", params }, limit);
  try {
    return frame(load);
  } catch (error) {
    if (!(error instanceof SidecarError)) throw error;
    const { sourceRoot, inputs } = load;
    const none = { written: [], links: [], folders: {}, found: {} };
    return frame({ sourceRoot, inputs, ...none });
  }
}
